import data from '../floor1-v11.14.json';
import type {FloorDef} from './types';

/* Floor 1: main lobby, reception, lobby lounge and coffee bar.
 * Plan read from OM SOLAVITA SG 11.14 page 3 (scripts/plan-tools/build_floor1.py); finishes follow the
 * photo set assets/sample_assets/other-floor: near-black oak, black stone with gold veins, warm LED shelves,
 * stepped ceilings, landscape paintings and the navy-and-gold carpet. */
export const FLOOR1:FloorDef={
 id:'f1',number:1,name:'Tầng 1',purpose:'Sảnh chính · Lounge · Coffee',accent:'#4d78b8',storey:3.6,
 versions:[{
  id:'f1-v11.14',short:'Bản 11.14',label:'OM SOLAVITA SG 11.14 · tầng 1 · sảnh chính',date:'2026-11-14',
  source:'OM SOLAVITA SG VERSION 11.14 — trang 3 (mặt bằng tầng 1 nội thất, TL 1/50)',drawingCapacity:'không ghi sức chứa',
  summary:['Sảnh chính với 2 quầy lễ tân 1.25 m, bàn hoa Ø0.96 m và tủ SHOWCASE','Lobby lounge 31 m²: bộ sofa và 2 bàn tròn','Coffee 46.9 m²: quầy 4 ghế bar, sofa 2.96 m, 5 bàn tròn Ø0.6 m','Văn phòng 16 m², kho 3 m², WC nam / nữ','Cửa chính kính khung gỗ, 13 bậc tam cấp và thang nâng ngoài trời'],
  data,reference:{url:'/refs/floor1-v11.14.png',title:'Bản vẽ OM 11.14 · tầng 1 · trang 3'},
  extras:[],
  zones:[
   {id:'lobby',name:'Sảnh chính',point:[9.6,7.6],view:[8.2,7.4]},
   {id:'reception',name:'Quầy lễ tân',point:[11.5,4.6],view:[11.5,3.6]},
   {id:'showcase',name:'Showcase',point:[6.9,4.4],view:[6.9,3.8]},
   {id:'lounge',name:'Lobby lounge',point:[17.6,4.8],view:[17.6,3.8]},
   {id:'coffee',name:'Coffee',point:[9.6,14.2],view:[9.6,13.8]},
   {id:'coffee-bar',name:'Trong quầy coffee',point:[9.0,11.9],view:[9.4,12.0]},
   {id:'lifts',name:'Sảnh thang máy',point:[3.9,7.8],view:[3.6,7.6]},
   {id:'office',name:'Văn phòng',point:[7.8,1.5],view:[7.2,1.5]},
   {id:'washroom',name:'Khu vệ sinh',point:[2.7,13.0],view:[3.7,13.6]},
  ],
  zoneAt:(x,y)=>{
   if(x>4.68&&x<11.95&&y<1.2)return 'Văn phòng';
   if(x>4.68&&x<9.3&&y<3)return 'Văn phòng';
   if(x<3.05&&y>2.9&&y<10.3)return 'Thang máy';
   if(x<4.8&&y<5.2)return 'Thang bộ & sảnh thang hàng';
   if(x<2.1&&y>10.5)return 'Thang bộ 2';
   if(x<5.45&&y>11.6)return 'Khu vệ sinh';
   if(x<4.6)return 'Sảnh thang máy';
   if(y>10.7)return 'Coffee';
   if(x>13.6)return 'Lobby lounge';
   if(y<4.6&&x>9.3)return 'Quầy lễ tân';
   if(y<4.8)return 'Showcase';
   return 'Sảnh chính';
  },
  floors:[],strips:null,
 }],
 themes:['noir','luxe','zen','indochine'],
 starts:[{name:'Linh',role:'Lễ tân',position:[11.5,4.5],yaw:0},{name:'Minh',role:'Pha chế',position:[9.4,11.95],yaw:0}],
 tray:[8.2,.92,11.06],shift:false,
 stoneWalls:['f1w_men_n','f1w_men_w','f1w_mid','f1w_men_stall','f1w_women_stall','f1w_women_j','f1w_wc_link','f1w_niche_s','f1w_lift_1a','f1w_lift_1b','f1w_lift_2a','f1w_lift_23e','f1w_lift_3b'],
 plainAt:(x,y)=>(x>4.7&&x<11.9&&y<1.15)||(x>4.6&&x<9.2&&y<2.9)||(x<4.6&&y<3)||(x<2&&y>10.5)||(x<2.9&&y<10.5),
 fills:[[6.2,7.6],[11.2,6.6],[17.2,3.9],[8.2,14.6],[12.2,13.4]],serviceLights:[[7,1.5],[9.4,11.9],[3.9,13.2]],
 decor:{
  base:'marble',
  finishes:[
   {id:'lounge',kind:'carpet',border:true,poly:[[14.12,1.52],[20.95,1.80],[21.86,1.84],[21.78,3.24],[20.76,3.24],[20.60,6.08],[14.06,6.02]]},
   {id:'coffee',kind:'herringbone',border:true,poly:[[5.90,10.72],[13.70,10.94],[13.64,15.40],[13.56,15.80],[13.36,16.14],[13.10,16.40],[12.76,16.56],[5.40,16.82]]},
   {id:'office',kind:'plank',poly:[[4.73,.02],[11.90,.06],[11.86,1.20],[9.30,1.12],[9.25,3.0],[4.73,2.95]]},
   {id:'wc',kind:'portoro',poly:[[3.66,11.72],[5.44,11.1],[5.34,16.84],[2.06,16.90],[2.12,14.87],[3.24,14.87],[3.26,13.2],[3.64,13.2]]},
   {id:'stair1',kind:'terrazzo',poly:[[.2,.68],[4.64,.80],[4.72,5.15],[3.12,5.12],[3.12,2.95],[.2,2.88]]},
   {id:'stair2',kind:'terrazzo',poly:[[.02,10.6],[1.75,10.62],[1.6,12.0],[1.44,13.36],[2.06,13.5],[1.98,16.92],[.02,16.98]]},
  ],
  trays:[
   {shape:'round',x:7.78,y:7.86,w:4.2,d:4.2},
   {shape:'rect',x:11.4,y:5.55,w:3.6,d:2.0,rot:1.6},
   {shape:'rect',x:17.2,y:3.95,w:5.4,d:2.9,rot:2.2},
   {shape:'rect',x:9.7,y:14.75,w:6.6,d:2.1,rot:.4},
  ],
  paintings:[
   {id:'lobby',art:'landscape',x:11.5,y:1.445,rot:2.6,w:2.6,h:1.43,cy:1.82},
   {id:'coffee',art:'landscape',x:9.4,y:10.675,rot:181.7,w:2.9,h:1.5,cy:1.75},
   {id:'lounge',art:'art_pine',x:17.15,y:1.605,rot:2.6,w:1.3,h:1.08,cy:1.8},
  ],
  cladding:[{x:11.5,y:1.39,rot:2.6,w:4.1}],
  plants:[
   {kind:'pachira',x:13.45,y:6.62,scale:1},{kind:'pachira',x:13.42,y:10.2,scale:1},{kind:'potted',x:3.94,y:16.02,scale:.85},
   {kind:'potted',x:20.35,y:5.72,scale:1},{kind:'potted',x:13.25,y:14.95,scale:.95},{kind:'potted',x:6.05,y:16.45,scale:.95},{kind:'potted',x:14.4,y:5.65,scale:.95}],
  pendants:[[6.75,15.45],[8.73,15.45],[10.27,15.38],[12.46,15.40],[13.33,12.98],[19.54,2.84],[19.31,4.93]],
  chandelier:{x:7.78,y:7.86,r:.95},
  medallion:{x:7.78,y:7.86,r:1.9},
  rugs:[{x:15.87,y:3.30,w:2.5,d:1.75,rot:2.6}],
  curtains:[7,8,9,10,16,18,19,20,21,22,23,25,27],
  exterior:{street:-1.95,
   terrace:[[13.9,6.2],[16.56,6.26],[16.48,12.58],[15.22,12.56],[15.2,13.9],[15.02,14.35],[14.7,14.56],[13.78,14.6],[13.8,11.9]],
   steps:{x0:16.54,x1:19.64,y0:6.82,y1:10.5,risers:13},
   planters:[{x:18.12,y:6.52,w:3.1,d:.54,rot:1.6},{x:17.12,y:10.83,w:1.22,d:.68,rot:1.6},{x:18.9,y:10.86,w:1.2,d:.66,rot:1.6}],
   column:[17.99,10.85,.5,.7],lift:{x:17.18,y:11.9,w:1.4,d:1.4}},
 },
};
