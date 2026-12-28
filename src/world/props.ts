import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {lodGlass} from './glassLod';

/* =====================================================================
 * Small things on shelves, counters and racks: books with printed spines, bottles with paper
 * labels and foil capsules, jars with something in them, tins, printed cartons, food tubs,
 * plates, rolled towels, binders. Every print is drawn once into one canvas atlas (fictional
 * Vietnamese brands and titles) and the pieces carry UVs into it, so a shelf costs a handful
 * of draw calls however much stands on it.
 * Tokens: "pr:<finish>" printed (atlas) materials, "pg:" glass, "pl:" liquid, "pm:" metal,
 * "pc:" glazed ceramic, "pp:" plastic or paint, "pw:" matte (wax, cork, wood, food).
 * ===================================================================== */

/** [u0,v0,u1,v1] in the atlas; a fifth element 1 turns the print a quarter (for lying books). */
export type Rect=number[];
/** Anything that merges geometry by material token: Furniture's Builder or PropBuilder. */
export interface Sink{add2(g:T.BufferGeometry,p:number[],c:string,r?:number[]):void}
type Rnd=()=>number;
type Ctx=CanvasRenderingContext2D;

function rng(seed:number):Rnd{let a=(seed>>>0)||1;return ()=>{a=(a+0x6D2B79F5)|0;let t=Math.imul(a^(a>>>15),1|a);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;};}
export function hashStr(s:string){let n=2166136261;for(let i=0;i<s.length;i++){n^=s.charCodeAt(i);n=Math.imul(n,16777619)>>>0;}return n;}
const pick=<X>(r:Rnd,a:readonly X[])=>a[Math.floor(r()*a.length)%a.length];

/* ---------------- the print atlas ---------------- */

const AW=4096,AH=2048,PAD=6;
const SERIF='Georgia,"Times New Roman",serif',SANS='"Segoe UI",Arial,sans-serif',HAND='"Segoe Print","Comic Sans MS",cursive',HEAVY='"Arial Black","Segoe UI Black",Impact,sans-serif';
const GOLD='#d6b26a',KRAFT='#b98f5f';
const CLOTH=['#5e1f1f','#1f2b44','#23402e','#a77b2c','#1d1c1b','#d9cdb2','#4a5560','#8a6a45','#24504f','#4a2740','#b58a2f','#7d8b6a','#ece6d8','#6b3326','#2e3a2a','#c8b48a'];
const TITLES=['LỊCH SỬ ĐÔNG DƯƠNG','SÀI GÒN XƯA','KIẾN TRÚC PHÁP','GỐM CHU ĐẬU','TRUYỆN KIỀU','HỘI HỌA VIỆT NAM','ẨM THỰC HUẾ','TRÀ VÀ THIỀN','PHỐ CỔ HỘI AN','SƠN MÀI','ÁO DÀI','LỤA VIỆT','MEKONG','HÀ NỘI BĂM SÁU PHỐ','ĐÀ LẠT','ĐẤT PHƯƠNG NAM','THƠ MỚI','TỪ ĐIỂN','ATLAS','INTERIORS','ARCHITECTURE','DESIGN','PHOTOGRAPHY','TRAVEL','THE ART OF TEA','INDOCHINE','COLONIAL HOUSES','GARDENS','COFFEE','HOTEL STORIES','PORCELAIN','LACQUER ART','HƯƠNG RỪNG CÀ MAU','RIVER LIFE','VĂN HÓA VIỆT','TÂY NGUYÊN'];
const AUTHORS=['NGUYỄN DU','T. LÊ','H. PHẠM','M. TRẦN','VŨ BẰNG','A. DUPONT','K. ĐỖ','L. HOÀNG','NXB TRẺ','NXB VĂN HỌC','SƠN NAM','J. MARTIN'];
const COVERS=[['SƠN MÀI','Nghệ thuật Việt'],['GỐM VIỆT','Bảy thế kỷ'],['NHÀ CỔ','Kiến trúc Đông Dương'],['ĐÀ LẠT','Một thời sương'],['MEKONG','River of nine dragons'],['HỘI AN','Phố và đèn']];
const BIND=['#1f2b44','#1d1c1b','#8a1f1f','#3f6a4a','#6a6f74','#c9a227'];
const BIND_TXT=['HỢP ĐỒNG 2026','KẾ TOÁN Q3','NHÂN SỰ','HÓA ĐƠN VAT','THIẾT BỊ','BẢO TRÌ'];
const ESTATES=['CHÂTEAU SƯƠNG MAI','DOMAINE LANGBIANG','VƯỜN NHO PHAN RANG','CẦU ĐẤT RESERVE','CLOS DU MÉKONG','LÊ GIA ESTATE','BẢO LỘC','NINH THUẬN','ĐỒI CÁT','HOA SƠN'];
const GRAPES=['CABERNET SAUVIGNON','SYRAH','MERLOT','CHARDONNAY','SAUVIGNON BLANC','ROSÉ'];
const BOXES:{t:string;s:string;ink:string}[]=[{t:'NƯỚC KHOÁNG',s:'500 ml × 24 chai',ink:'#1f4f9a'},{t:'NƯỚC CAM ÉP',s:'1 L × 12 hộp',ink:'#c8620f'},{t:'SỮA TƯƠI',s:'1 L × 12 hộp',ink:'#2a7a3a'},{t:'GIẤY VỆ SINH',s:'10 cuộn × 6 túi',ink:'#2a5aa8'},{t:'KHĂN GIẤY ĂN',s:'100 tờ × 40 gói',ink:'#1f7a78'},{t:'DẦU ĂN',s:'5 L × 4 can',ink:'#b8700c'},{t:'MÌ GẠO',s:'500 g × 30 gói',ink:'#b3261e'},{t:'NƯỚC RỬA CHÉN',s:'3,8 kg × 4 can',ink:'#5a3a9a'}];
const FOODS=['beans','tea','rice','pepper','chili','turmeric','salt'] as const;

function lum(hex:string){const n=parseInt(hex.slice(1),16);return(.2126*(n>>16&255)+.7152*(n>>8&255)+.0722*(n&255))/255;}
function grain(c:Ctx,w:number,h:number,r:Rnd,n:number,dark=.07,light=.05){for(let i=0;i<n;i++){c.fillStyle=r()<.5?`rgba(0,0,0,${dark*r()})`:`rgba(255,255,255,${light*r()})`;c.fillRect(r()*w,r()*h,1+r()*1.6,1+r()*1.6);}}
function fibres(c:Ctx,w:number,h:number,r:Rnd,n:number,col:string,vertical=false){c.strokeStyle=col;c.lineWidth=1;for(let i=0;i<n;i++){const x=r()*w,y=r()*h,l=3+r()*12,a=(vertical?Math.PI/2:0)+(r()-.5)*.5;c.globalAlpha=.05+r()*.09;c.beginPath();c.moveTo(x,y);c.lineTo(x+Math.cos(a)*l,y+Math.sin(a)*l);c.stroke();}c.globalAlpha=1;}
function text(c:Ctx,s:string,x:number,y:number,font:string,color:string,maxW=0,align:CanvasTextAlign='center'){
 c.font=font;c.fillStyle=color;c.textAlign=align;c.textBaseline='middle';const m=c.measureText(s).width;
 if(maxW&&m>maxW){c.save();c.translate(x,y);c.scale(maxW/m,1);c.fillText(s,0,0);c.restore();}else c.fillText(s,x,y);}
/** Text running down a spine (top of the letters to the right, as on a shelf). */
function vtext(c:Ctx,s:string,x:number,y:number,font:string,color:string,maxLen:number){c.save();c.translate(x,y);c.rotate(Math.PI/2);text(c,s,0,0,font,color,maxLen);c.restore();}
function cloth(c:Ctx,w:number,h:number,r:Rnd,light:boolean){fibres(c,w,h,r,Math.ceil(w*h/22),light?'#000':'#fff',true);grain(c,w,h,r,Math.ceil(w*h/30),.09,.05);}
function roundSpine(c:Ctx,w:number,h:number){const g=c.createLinearGradient(0,0,w,0);g.addColorStop(0,'rgba(0,0,0,.30)');g.addColorStop(.2,'rgba(0,0,0,0)');g.addColorStop(.55,'rgba(255,255,255,.07)');g.addColorStop(.82,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(0,0,0,.32)');c.fillStyle=g;c.fillRect(0,0,w,h);}
function rrect(c:Ctx,x:number,y:number,w:number,h:number,r:number){c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath();}
function leaf(c:Ctx,x:number,y:number,len:number,a:number,col:string){c.save();c.translate(x,y);c.rotate(a);c.fillStyle=col;c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(len*.5,-len*.32,len,0);c.quadraticCurveTo(len*.5,len*.32,0,0);c.fill();c.restore();}
function crest(c:Ctx,x:number,y:number,rad:number,ink:string){c.strokeStyle=ink;c.lineWidth=1.4;c.beginPath();c.arc(x,y,rad,0,7);c.stroke();c.lineWidth=.7;c.beginPath();c.arc(x,y,rad-4,0,7);c.stroke();
 for(let k=0;k<5;k++)leaf(c,x,y+rad*.35,rad*.62,-Math.PI/2+(k-2)*.42,ink);c.fillStyle=ink;for(let k=0;k<6;k++){c.beginPath();c.arc(x+(k%3-1)*4,y+rad*.45+Math.floor(k/3)*4,1.8,0,7);c.fill();}}
function barcode(c:Ctx,x:number,y:number,w:number,h:number,r:Rnd,ink='#1d1c1b'){c.fillStyle='#f4f1ea';c.fillRect(x-3,y-3,w+6,h+12);c.fillStyle=ink;for(let u=0;u<w;){const t=1+Math.floor(r()*3);if(r()<.55)c.fillRect(x+u,y,t,h);u+=t+1;}text(c,'8 936 0'+Math.floor(r()*90000+10000),x+w/2,y+h+5,`7px ${SANS}`,ink,w);}
function upArrows(c:Ctx,x:number,y:number,s:number,ink:string){c.strokeStyle=ink;c.fillStyle=ink;c.lineWidth=s*.12;for(const dx of [0,s*.55]){c.beginPath();c.moveTo(x+dx,y+s);c.lineTo(x+dx,y+s*.25);c.stroke();c.beginPath();c.moveTo(x+dx-s*.2,y+s*.32);c.lineTo(x+dx,y);c.lineTo(x+dx+s*.2,y+s*.32);c.fill();}c.lineWidth=s*.08;c.beginPath();c.moveTo(x-s*.25,y+s*1.12);c.lineTo(x+s*.8,y+s*1.12);c.stroke();}
function glassIcon(c:Ctx,x:number,y:number,s:number,ink:string){c.strokeStyle=ink;c.lineWidth=s*.09;c.beginPath();c.moveTo(x,y);c.lineTo(x+s*.6,y);c.quadraticCurveTo(x+s*.62,y+s*.5,x+s*.3,y+s*.55);c.quadraticCurveTo(x-s*.02,y+s*.5,x,y);c.stroke();c.beginPath();c.moveTo(x+s*.3,y+s*.55);c.lineTo(x+s*.3,y+s*.95);c.moveTo(x+s*.1,y+s);c.lineTo(x+s*.5,y+s);c.stroke();}

type Draw=(c:Ctx,w:number,h:number,r:Rnd)=>void;
interface Cell{name:string;w:number;h:number;bg:string;draw:Draw}

function spine(c:Ctx,w:number,h:number,r:Rnd,i:number){
 const col=CLOTH[i%CLOTH.length],light=lum(col)>.62,ink=light?'#2b2520':(i%3===0?'#efe6d0':GOLD);cloth(c,w,h,r,light);
 const st=i%4,title=TITLES[(i*7)%TITLES.length],author=AUTHORS[(i*5)%AUTHORS.length];c.fillStyle=ink;
 if(st===0){for(const [y,t] of [[14,3],[20,1.4],[h-22,1.4],[h-17,3]])c.fillRect(3,y,w-6,t);vtext(c,title,w/2,h*.47,`bold 15px ${SERIF}`,ink,h*.56);vtext(c,author,w/2,h*.82,`11px ${SERIF}`,ink,h*.18);}
 else if(st===1){c.fillStyle='rgba(12,10,8,.55)';c.fillRect(4,h*.1,w-8,h*.52);c.strokeStyle=GOLD;c.lineWidth=1.2;c.strokeRect(6.5,h*.1+3,w-13,h*.52-6);vtext(c,title,w/2,h*.36,`bold 14px ${SERIF}`,GOLD,h*.44);c.fillStyle=GOLD;c.beginPath();c.arc(w/2,h*.8,4.5,0,7);c.fill();}
 else if(st===2){const band=light?'#1d1c1b':'#e9e1cf';c.fillStyle=band;c.fillRect(0,0,w,h*.17);c.fillRect(0,h-18,w,18);vtext(c,title,w/2,h*.56,`600 14px ${SANS}`,ink,h*.58);text(c,'§',w/2,h-9,`bold 12px ${SERIF}`,light?'#e9e1cf':'#1d1c1b');}
 else{vtext(c,title,w/2,h*.42,`600 14px ${SANS}`,ink,h*.58);vtext(c,author,w/2,h*.84,`11px ${SANS}`,ink,h*.2);}
 roundSpine(c,w,h);
}
function cover(c:Ctx,w:number,h:number,r:Rnd,i:number){
 const [a,b]=COVERS[i];
 if(i<3){const col=CLOTH[(i*5+3)%CLOTH.length],light=lum(col)>.62,ink=light?'#2b2520':GOLD;cloth(c,w,h,r,light);c.strokeStyle=ink;c.lineWidth=2;c.strokeRect(10,10,w-20,h-20);c.lineWidth=.8;c.strokeRect(15,15,w-30,h-30);
  text(c,a,w/2,h*.36,`bold 19px ${SERIF}`,ink,w-40);text(c,b,w/2,h*.48,`italic 12px ${SERIF}`,ink,w-40);crest(c,w/2,h*.71,15,ink);return;}
 const sky=c.createLinearGradient(0,0,0,h*.62);sky.addColorStop(0,['#9fb6c4','#e7b98a','#7f9a86'][i-3]);sky.addColorStop(1,['#e6e0cf','#f3dcc0','#d8d2b8'][i-3]);c.fillStyle=sky;c.fillRect(0,0,w,h*.62);
 c.fillStyle=['#4d6455','#8a5a3a','#3d5a44'][i-3];c.beginPath();c.moveTo(0,h*.5);for(let x=0;x<=w;x+=8)c.lineTo(x,h*.46-Math.sin(x*.05+i)*12-r()*5);c.lineTo(w,h*.62);c.lineTo(0,h*.62);c.fill();
 c.fillStyle='rgba(20,30,25,.55)';c.fillRect(0,h*.56,w,h*.06);grain(c,w,h*.62,r,700,.08,.08);
 c.fillStyle='#f4efe4';c.fillRect(0,h*.62,w,h*.38);text(c,a,w/2,h*.73,`bold 17px ${SANS}`,'#1d1c1b',w-24);text(c,b,w/2,h*.85,`11px ${SANS}`,'#6b5a45',w-24);
}
function binder(c:Ctx,w:number,h:number,r:Rnd,i:number){
 grain(c,w,h,r,900,.06,.08);const g=c.createLinearGradient(0,0,w,0);g.addColorStop(0,'rgba(255,255,255,.12)');g.addColorStop(.5,'rgba(255,255,255,0)');g.addColorStop(1,'rgba(0,0,0,.25)');c.fillStyle=g;c.fillRect(0,0,w,h);
 c.fillStyle='#f3f0e8';c.fillRect(7,h*.1,w-14,h*.5);c.strokeStyle='rgba(0,0,0,.25)';c.strokeRect(7.5,h*.1+.5,w-15,h*.5-1);vtext(c,BIND_TXT[i],w/2,h*.35,`15px ${HAND}`,'#1f2b44',h*.44);
 c.fillStyle='rgba(0,0,0,.55)';c.beginPath();c.ellipse(w/2,h*.82,9,16,0,0,7);c.fill();c.strokeStyle='rgba(255,255,255,.25)';c.lineWidth=1.5;c.beginPath();c.ellipse(w/2,h*.82,10,17,0,0,7);c.stroke();
}
function weavePattern(c:Ctx,w:number,h:number,r:Rnd,base:string,dark:boolean){
 c.fillStyle=base;c.fillRect(0,0,w,h);const s=12;
 for(let y=0;y<h;y+=s)for(let x=0;x<w;x+=s){const over=((x+y)/s)%2===0;const g=over?c.createLinearGradient(x,y,x,y+s):c.createLinearGradient(x,y,x+s,y);
  g.addColorStop(0,`rgba(0,0,0,${dark?.45:.3})`);g.addColorStop(.5,`rgba(255,235,200,${dark?.05:.18})`);g.addColorStop(1,`rgba(0,0,0,${dark?.45:.3})`);c.fillStyle=g;c.fillRect(x+.5,y+.5,s-1,s-1);}
 grain(c,w,h,r,1500,.12,.06);
}
function sackPrint(c:Ctx,w:number,h:number,r:Rnd,i:number){
 c.strokeStyle='rgba(0,0,0,.08)';c.lineWidth=1;for(let y=0;y<h;y+=4){c.beginPath();c.moveTo(0,y);c.lineTo(w,y+2);c.stroke();}for(let x=0;x<w;x+=4){c.beginPath();c.moveTo(x,0);c.lineTo(x+2,h);c.stroke();}
 const ink=i?'#a3191b':'#1f6b33';c.strokeStyle=ink;c.lineWidth=5;c.strokeRect(14,14,w-28,h-28);
 text(c,i?'GẠO TÁM THƠM':'GẠO ST25',w/2,h*.3,`bold 30px ${SERIF}`,ink,w-44);text(c,i?'HẢI HẬU · NAM ĐỊNH':'SÓC TRĂNG',w/2,h*.42,`13px ${SANS}`,ink,w-50);
 c.fillStyle='#f3eedb';for(let k=0;k<22;k++){c.beginPath();c.ellipse(w/2+(r()-.5)*90,h*.58+(r()-.5)*36,7,3,r()*3,0,7);c.fill();c.strokeStyle='rgba(0,0,0,.25)';c.lineWidth=.8;c.stroke();}
 c.fillStyle='#c0281c';rrect(c,w/2-46,h*.74,92,42,8);c.fill();text(c,'25 KG',w/2,h*.74+21,`bold 24px ${HEAVY}`,'#fff4d8',84);grain(c,w,h,r,900,.06,.05);
}
function boxFront(c:Ctx,w:number,h:number,r:Rnd,i:number){
 const b=BOXES[i];fibres(c,w,h,r,700,'#5a3a1a');grain(c,w,h,r,1500,.08,.05);c.globalAlpha=.9;
 c.strokeStyle=b.ink;c.lineWidth=3;c.strokeRect(10,10,w-20,h-20);
 c.fillStyle=b.ink;c.beginPath();c.arc(40,40,18,0,7);c.fill();text(c,['SV','LV','TH','AN','MT','HG','BM','LX'][i],40,41,`bold 15px ${SANS}`,'#e8d8b8');
 text(c,b.t,w/2+14,h*.36,`bold 30px ${SANS}`,b.ink,w-96);text(c,b.s,w/2+14,h*.55,`17px ${SANS}`,b.ink,w-110);
 upArrows(c,w-52,h-66,30,b.ink);if(i%3===0)glassIcon(c,w-98,h-62,30,b.ink);
 barcode(c,24,h-62,86,30,r);c.globalAlpha=1;
}
function boxSide(c:Ctx,w:number,h:number,r:Rnd,i:number){
 const b=BOXES[i];fibres(c,w,h,r,500,'#5a3a1a');grain(c,w,h,r,1100,.08,.05);c.globalAlpha=.88;
 text(c,b.t,w/2,h*.3,`bold 20px ${SANS}`,b.ink,w-30);text(c,i%2?'HÀNG DỄ VỠ':'XẾP CHỒNG TỐI ĐA 5 THÙNG',w/2,h*.48,`bold 12px ${SANS}`,b.ink,w-30);
 text(c,'NSX: 12/2026 · HSD: 12/2027',w/2,h*.62,`11px ${SANS}`,b.ink,w-30);upArrows(c,w/2-14,h-62,30,b.ink);c.globalAlpha=1;
}
function wineLabel(c:Ctx,w:number,h:number,r:Rnd,i:number){
 const st=i%5,name=ESTATES[i%ESTATES.length],yr=String(2015+(i*3)%7),grape=GRAPES[i%GRAPES.length];
 c.fillStyle=['#efe7d4','#1c1a18','#f6f3ec','#cfb68c','#f1eadb'][st];c.fillRect(0,0,w,h);grain(c,w,h,r,900,.06,.05);
 const ink=st===1?GOLD:st===3?'#3a2614':'#2a2420';
 if(st===0){c.strokeStyle=ink;c.lineWidth=2;c.strokeRect(8,8,w-16,h-16);c.lineWidth=.8;c.strokeRect(13,13,w-26,h-26);crest(c,w/2,44,17,ink);text(c,name,w/2,86,`bold 16px ${SERIF}`,ink,w-40);text(c,grape,w/2,106,`9px ${SERIF}`,ink,w-50);text(c,yr,w/2,130,`bold 15px ${SERIF}`,'#7a1f22');}
 else if(st===1){c.strokeStyle=GOLD;c.lineWidth=1.5;c.strokeRect(10,10,w-20,h-20);for(let k=0;k<7;k++)leaf(c,w/2,50,20,-Math.PI/2+(k-3)*.35,GOLD);text(c,name,w/2,88,`bold 15px ${SERIF}`,GOLD,w-40);text(c,'GRAND VIN · '+yr,w/2,112,`10px ${SERIF}`,GOLD,w-40);text(c,grape,w/2,132,`8px ${SANS}`,'#bfa572',w-40);}
 else if(st===2){text(c,name[0],52,h/2,`64px ${SERIF}`,'#7a1f22');c.fillStyle='#2a2420';c.fillRect(96,40,1.2,h-80);text(c,name,160,h*.42,`600 13px ${SANS}`,ink,110);text(c,grape,160,h*.58,`9px ${SANS}`,'#6b5a45',110);text(c,yr,160,h*.72,`11px ${SANS}`,ink,110);}
 else if(st===3){c.strokeStyle='rgba(58,38,20,.8)';c.lineWidth=2;c.beginPath();c.arc(w/2,h/2,58,0,7);c.stroke();text(c,name,w/2,h*.42,`bold 15px ${SERIF}`,ink,96);text(c,'— '+yr+' —',w/2,h*.6,`12px ${SERIF}`,ink,96);fibres(c,w,h,r,300,'#3a2614');}
 else{c.fillStyle='#7a1f22';c.fillRect(0,0,w,30);text(c,'RESERVE',w/2,15,`bold 12px ${SERIF}`,'#f1e3c0');text(c,name,w/2,72,`bold 17px ${SERIF}`,ink,w-30);text(c,grape,w/2,98,`10px ${SERIF}`,ink,w-30);text(c,yr,w/2,128,`bold 14px ${SERIF}`,ink);}
}
function liquorLabel(c:Ctx,w:number,h:number,r:Rnd,i:number){
 const bg=['#151311','#a3191b','#f3ece0','#f6f6f2','#5a3112','#f4f3ef'][i];c.fillStyle=bg;c.fillRect(0,0,w,h);grain(c,w,h,r,800,.07,.06);
 if(i===0){c.strokeStyle=GOLD;c.lineWidth=1.5;c.strokeRect(9,9,w-18,h-18);text(c,'RESERVE',w/2,36,`10px ${SERIF}`,GOLD);text(c,'SƠN TRÀ',w/2,72,`bold 24px ${SERIF}`,GOLD,w-30);text(c,'12 NĂM',w/2,104,`bold 16px ${SERIF}`,'#efe2c2');text(c,'SINGLE MALT',w/2,132,`8px ${SANS}`,GOLD);crest(c,w/2,152,9,GOLD);}
 else if(i===1){c.strokeStyle='#f0d27a';c.lineWidth=2;c.strokeRect(8,8,w-16,h-16);text(c,'RƯỢU NẾP',w/2,h*.38,`bold 24px ${SERIF}`,'#fff1cf',w-24);text(c,'CÁI HOA VÀNG',w/2,h*.55,`13px ${SERIF}`,'#f0d27a',w-24);text(c,'40%',w/2,h*.76,`bold 14px ${SANS}`,'#fff1cf');}
 else if(i===2){for(let k=0;k<9;k++){c.fillStyle=`rgba(${190+k*5},${90+k*8},${110+k*6},.75)`;c.beginPath();c.arc(30+r()*100,25+r()*55,5+r()*6,0,7);c.fill();}text(c,'RƯỢU MƠ',w/2,h*.62,`bold 22px ${SERIF}`,'#6b1f2a',w-24);text(c,'YÊN TỬ',w/2,h*.78,`12px ${SERIF}`,'#6b1f2a');}
 else if(i===3){for(let k=0;k<12;k++)leaf(c,30+k*9,40+Math.sin(k)*10,18,-.6+k*.12,'#3f6a4a');text(c,'GIN',w/2,h*.58,`bold 34px ${SERIF}`,'#1f3f6b');text(c,'SÔNG HƯƠNG · DRY',w/2,h*.78,`10px ${SANS}`,'#1f3f6b',w-20);}
 else if(i===4){c.strokeStyle=GOLD;c.lineWidth=1;c.strokeRect(10,10,w-20,h-20);text(c,'RUM MÍA',w/2,h*.42,`bold 22px ${SERIF}`,GOLD,w-30);text(c,'TÂY NINH · 7 NĂM',w/2,h*.62,`10px ${SERIF}`,'#efe2c2',w-30);}
 else{text(c,'VODKA',w/2,h*.45,`300 28px ${SANS}`,'#1d1c1b');c.fillStyle='#7a1f22';c.fillRect(w/2-30,h*.58,60,2);text(c,'HẠ LONG',w/2,h*.7,`11px ${SANS}`,'#1d1c1b');}
}
function sauceLabel(c:Ctx,w:number,h:number,r:Rnd,i:number){
 const spec=[{bg:'#b3191b',ink:'#ffd84a',t:'NƯỚC MẮM',s:'CÁ CƠM · 40 ĐỘ ĐẠM'},{bg:'#3a1d0e',ink:'#f2c14e',t:'XÌ DẦU',s:'LÊN MEN TỰ NHIÊN'},{bg:'#f6f1e6',ink:'#c0281c',t:'TƯƠNG ỚT',s:'ỚT TƯƠI · TỎI'},{bg:'#f2c230',ink:'#1f6b33',t:'DẦU ĂN',s:'DẦU ĐẬU NÀNH 1 L'},{bg:'#2a1a0c',ink:'#e8c46a',t:'DẦU MÈ',s:'MÈ RANG NGUYÊN CHẤT'},{bg:'#f4f6f8',ink:'#1f4f9a',t:'GIẤM GẠO',s:'LÊN MEN TỪ GẠO'}][i];
 c.fillStyle=spec.bg;c.fillRect(0,0,w,h);grain(c,w,h,r,700,.06,.06);c.strokeStyle=spec.ink;c.lineWidth=2;c.strokeRect(7,7,w-14,h-14);
 text(c,spec.t,w/2,h*.4,`bold 26px ${SERIF}`,spec.ink,w-30);text(c,spec.s,w/2,h*.62,`bold 11px ${SANS}`,spec.ink,w-30);
 if(i===0){c.fillStyle=spec.ink;c.beginPath();c.ellipse(w/2,h*.82,22,7,0,0,7);c.fill();c.beginPath();c.moveTo(w/2+18,h*.82);c.lineTo(w/2+32,h*.82-8);c.lineTo(w/2+32,h*.82+8);c.fill();}
 else if(i===2)for(let k=0;k<3;k++){c.fillStyle='#c0281c';c.beginPath();c.ellipse(w/2-24+k*24,h*.82,11,5,.4,0,7);c.fill();c.fillStyle='#2f7a3a';c.fillRect(w/2-34+k*24,h*.82-6,5,4);}
 else text(c,'500 ml',w/2,h*.82,`11px ${SANS}`,spec.ink);
}
function syrupLabel(c:Ctx,w:number,h:number,r:Rnd,i:number){
 const spec=[{bg:'#2c1a10',ink:'#e8b66a',t:'CARAMEL'},{bg:'#efe6c8',ink:'#5a3a1a',t:'VANI'},{bg:'#4a2c18',ink:'#f0d6a0',t:'HẠT PHỈ'},{bg:'#e7efc6',ink:'#2f5a2a',t:'SẢ GỪNG'}][i];
 c.fillStyle=spec.bg;c.fillRect(0,0,w,h);grain(c,w,h,r,500,.06,.06);c.fillStyle=spec.ink;c.fillRect(0,14,w,2);c.fillRect(0,h-16,w,2);
 text(c,'SIRO',w/2,h*.3,`10px ${SANS}`,spec.ink);text(c,spec.t,w/2,h*.52,`bold 22px ${SERIF}`,spec.ink,w-20);text(c,'750 ml',w/2,h*.74,`9px ${SANS}`,spec.ink);
}
function spaLabel(c:Ctx,w:number,h:number,r:Rnd,i:number){
 c.fillStyle='#f4efe4';c.fillRect(0,0,w,h);grain(c,w,h,r,500,.05,.05);for(let k=0;k<6;k++)leaf(c,w/2-30+k*2,34,22+k*2,-Math.PI/2+(k-2.5)*.38,'#6f7f5a');
 text(c,['TINH DẦU','TINH DẦU','DẦU DỪA','MUỐI TẮM'][i],w/2,h*.6,`9px ${SANS}`,'#5a4a3a');text(c,['SẢ CHANH','TRÀM HUẾ','MASSAGE','BIỂN SA HUỲNH'][i],w/2,h*.76,`bold 14px ${SERIF}`,'#3a2c1f',w-16);
}
function jarLabel(c:Ctx,w:number,h:number,r:Rnd,i:number){
 const t=['CÀ PHÊ CẦU ĐẤT','TRÀ SEN TÂY HỒ','TRÀ Ô LONG','ĐƯỜNG THỐT NỐT','HẠT TIÊU ĐEN','MUỐI HỒNG'][i];
 c.fillStyle=i%2?'#efe6d0':'#c9a878';c.fillRect(0,0,w,h);grain(c,w,h,r,500,.06,.05);c.strokeStyle='#3a2614';c.lineWidth=1.2;rrect(c,6,6,w-12,h-12,10);c.stroke();
 text(c,t,w/2,h*.45,`bold 15px ${SERIF}`,'#2a1a0e',w-26);text(c,['250 g','100 g','100 g','500 g','80 g','120 g'][i],w/2,h*.7,`10px ${SANS}`,'#5a3a1a');
}
function canLabel(c:Ctx,w:number,h:number,r:Rnd,i:number){
 const spec=[{bg:'#c0281c',ink:'#fff4d8',t:'CÀ CHUA BI',fruit:'#e23a24'},{bg:'#f4f0e6',ink:'#2f6b3a',t:'NƯỚC CỐT DỪA',fruit:'#7a5a3a'},{bg:'#1f4f9a',ink:'#fff',t:'SỮA ĐẶC',fruit:'#f4f0e6'},{bg:'#2f7a3a',ink:'#fff8de',t:'ĐẬU HÀ LAN',fruit:'#8bc34a'},{bg:'#1d3a2a',ink:GOLD,t:'TRÀ XANH THÁI NGUYÊN',fruit:'#4a6a3a'}][i];
 for(const ox of [0,w/2]){c.fillStyle=spec.bg;c.fillRect(ox,0,w/2,h);c.fillStyle=spec.fruit;for(let k=0;k<5;k++){c.beginPath();c.arc(ox+60+k*24,h*.7+Math.sin(k)*6,10,0,7);c.fill();}
  text(c,spec.t,ox+w/4,h*.36,`bold 20px ${SANS}`,spec.ink,w/2-30);c.fillStyle=spec.ink;c.fillRect(ox+20,h*.5,w/2-40,1.5);}
 grain(c,w,h,r,900,.05,.07);const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'rgba(255,255,255,.2)');g.addColorStop(.12,'rgba(0,0,0,0)');g.addColorStop(.9,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(0,0,0,.2)');c.fillStyle=g;c.fillRect(0,0,w,h);
}
function cratePrint(c:Ctx,w:number,h:number,r:Rnd){for(let y=0;y<3;y++)for(let x=0;x<8;x++){c.fillStyle='#5a0f0b';rrect(c,10+x*34,14+y*40,26,28,6);c.fill();}c.fillStyle='#f4efe4';rrect(c,w/2-56,h-36,112,26,4);c.fill();text(c,'NƯỚC NGỌT',w/2,h-23,`bold 13px ${SANS}`,'#b3261e');grain(c,w,h,r,800,.08,.08);}
function crateTop(c:Ctx,w:number,h:number,r:Rnd){for(let y=0;y<4;y++)for(let x=0;x<6;x++){const cx=w*(x+.5)/6,cy=h*(y+.5)/4,g=c.createRadialGradient(cx-4,cy-4,2,cx,cy,17);g.addColorStop(0,'#fff');g.addColorStop(.5,x%2?'#c9ccd0':'#c0281c');g.addColorStop(1,'#3a1210');c.fillStyle=g;c.beginPath();c.arc(cx,cy,16,0,7);c.fill();c.strokeStyle='rgba(0,0,0,.35)';for(let k=0;k<12;k++){const a=k*Math.PI/6;c.beginPath();c.moveTo(cx+Math.cos(a)*12,cy+Math.sin(a)*12);c.lineTo(cx+Math.cos(a)*16,cy+Math.sin(a)*16);c.stroke();}}grain(c,w,h,r,500,.1,.05);}
function packSide(c:Ctx,w:number,h:number,r:Rnd){const n=6,bw=w/n;for(let k=0;k<n;k++){const x=k*bw,g=c.createLinearGradient(x,0,x+bw,0);g.addColorStop(0,'#9fb3bf');g.addColorStop(.35,'#eef5f8');g.addColorStop(.7,'#c9d8e0');g.addColorStop(1,'#8fa3af');c.fillStyle=g;rrect(c,x+3,22,bw-6,h-26,10);c.fill();c.fillStyle='#2f6db5';c.fillRect(x+bw/2-8,4,16,18);c.fillStyle='#1f4f9a';c.fillRect(x+3,h*.48,bw-6,h*.24);text(c,'NƯỚC',x+bw/2,h*.6,`bold 9px ${SANS}`,'#fff',bw-10);}
 c.strokeStyle='rgba(255,255,255,.55)';c.lineWidth=3;for(let k=0;k<5;k++){c.beginPath();c.moveTo(r()*w,0);c.lineTo(r()*w,h);c.stroke();}}
function packTop(c:Ctx,w:number,h:number,r:Rnd){c.fillStyle='#cfdbe3';c.fillRect(0,0,w,h);for(let y=0;y<4;y++)for(let x=0;x<6;x++){const cx=w*(x+.5)/6,cy=h*(y+.5)/4,g=c.createRadialGradient(cx-3,cy-3,1,cx,cy,13);g.addColorStop(0,'#7fb0ef');g.addColorStop(1,'#1f4f9a');c.fillStyle=g;c.beginPath();c.arc(cx,cy,12,0,7);c.fill();}c.strokeStyle='rgba(255,255,255,.6)';c.lineWidth=4;for(let k=0;k<4;k++){c.beginPath();c.moveTo(0,r()*h);c.lineTo(w,r()*h);c.stroke();}}
function tubLabel(c:Ctx,w:number,h:number,r:Rnd,i:number){
 grain(c,w,h,r,700,.04,.08);c.strokeStyle='rgba(60,70,80,.55)';c.fillStyle='rgba(60,70,80,.6)';c.lineWidth=1;for(let k=1;k<6;k++){const y=h-k*h/6;c.beginPath();c.moveTo(8,y);c.lineTo(k%2?18:26,y);c.stroke();if(k%2===0)text(c,String(k/2)+' L',32,y,`9px ${SANS}`,'rgba(60,70,80,.7)',30,'left');}
 c.save();c.translate(w*.58,h*.38);c.rotate(-.04);c.fillStyle='#4d8fd6';c.fillRect(-62,-15,124,30);c.strokeStyle='rgba(0,0,0,.15)';c.strokeRect(-62,-15,124,30);text(c,['HÀNH PHI 26/12','NƯỚC DÙNG 26/12','RAU THƠM 27/12'][i],0,1,`13px ${HAND}`,'#0f1d33',116);c.restore();
}
function jugLabel(c:Ctx,w:number,h:number,r:Rnd,i:number){c.fillStyle=i?'#f4f6f8':'#e8f2e6';c.fillRect(0,0,w,h);grain(c,w,h,r,500,.05,.05);c.fillStyle=i?'#1f4f9a':'#2f7a3a';c.beginPath();c.arc(w/2,h*.3,26,0,7);c.fill();text(c,i?'NƯỚC LAU SÀN':'NƯỚC TẨY',w/2,h*.62,`bold 16px ${SANS}`,i?'#1f4f9a':'#2f7a3a',w-20);text(c,'3,8 L',w/2,h*.8,`11px ${SANS}`,'#333');}
function bagLabel(c:Ctx,w:number,h:number,r:Rnd,i:number){
 if(i===2){c.fillStyle='#1d1c1b';c.fillRect(0,0,w,h);grain(c,w,h,r,700,.05,.06);}else{fibres(c,w,h,r,500,'#5a3a1a');grain(c,w,h,r,900,.08,.05);}
 c.fillStyle=i===2?GOLD:'#f4efe4';rrect(c,16,h*.3,w-32,h*.44,8);c.fill();const ink=i===2?'#1d1c1b':'#3a2614';
 text(c,'CÀ PHÊ',w/2,h*.4,`11px ${SANS}`,ink);text(c,['ROBUSTA','ARABICA','CULI'][i],w/2,h*.52,`bold 20px ${SERIF}`,ink,w-44);text(c,['BẢO LỘC','CẦU ĐẤT','BUÔN MA THUỘT'][i],w/2,h*.64,`9px ${SANS}`,ink,w-44);
 c.fillStyle='rgba(0,0,0,.25)';c.fillRect(w/2-10,h*.12,20,12);
}
function terry(c:Ctx,w:number,h:number,r:Rnd,col:string){c.fillStyle=col;c.fillRect(0,0,w,h);for(let i=0;i<w*h/2.2;i++){c.fillStyle=r()<.5?`rgba(0,0,0,${.05+r()*.07})`:`rgba(255,255,255,${.05+r()*.08})`;c.beginPath();c.arc(r()*w,r()*h,.8+r()*.9,0,7);c.fill();}
 c.fillStyle='rgba(0,0,0,.07)';c.fillRect(0,h*.78,w,6);c.fillRect(0,h*.78+9,w,2);}
/** Garment outlines, hanger at the origin, hanging down -y (metres); prints map x∈[-.3,.3], y∈[-.92,0]. */
const JACKET=[[-.07,0],[-.2,-.045],[-.255,-.085],[-.28,-.6],[-.195,-.62],[-.19,-.23],[-.205,-.76],[.205,-.76],[.19,-.23],[.195,-.62],[.28,-.6],[.255,-.085],[.2,-.045],[.07,0],[0,-.05]];
const APRON=[[-.12,-.03],[-.12,-.24],[-.25,-.34],[-.27,-.9],[.27,-.9],[.25,-.34],[.12,-.24],[.12,-.03]],APR_COL=['#2b2a30','#3c4a5e','#6b5a45'];
const GX=(x:number,w:number)=>(x+.3)/.6*w,GY=(y:number,h:number)=>-y/.92*h;
/** Clears everything outside a garment outline, so the print itself carries the cut (alpha-tested). */
function cutOut(c:Ctx,w:number,h:number,pts:number[][]){
 c.globalCompositeOperation='destination-in';c.fillStyle='#000';c.beginPath();
 pts.forEach(([a,b],k)=>{const x=GX(a,w),y=GY(b,h);if(k)c.lineTo(x,y);else c.moveTo(x,y);});c.closePath();c.fill();c.globalCompositeOperation='source-over';}
/** White double-breasted chef jacket: drape shading, mandarin collar, two rows of knot buttons, gold name; the back
 * (front=false) keeps the collar, yoke and centre seam only. */
function jacketPrint(c:Ctx,w:number,h:number,r:Rnd,front=true){
 const X=(x:number)=>GX(x,w),Y=(y:number)=>GY(y,h);
 c.fillStyle='#f4f2ed';c.fillRect(0,0,w,h);fibres(c,w,h,r,260,'#8a8378',true);grain(c,w,h,r,1600,.04,.04);
 for(let i=0;i<7;i++){const x=r()*w,g=c.createLinearGradient(x-12,0,x+12,0);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(.5,'rgba(60,50,40,.08)');g.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=g;c.fillRect(x-12,Y(-.2),24,h);}
 // Sleeves hang against the body: a soft shadow in the slit between them.
 for(const sg of [-1,1]){const x0=X(sg*.16),x1=X(sg*.215),g=c.createLinearGradient(x0,0,x1,0);g.addColorStop(0,'rgba(60,50,40,0)');g.addColorStop(.62,'rgba(60,50,40,.2)');g.addColorStop(.7,'rgba(60,50,40,.3)');g.addColorStop(1,'rgba(60,50,40,.06)');
  c.fillStyle=g;c.fillRect(Math.min(x0,x1),Y(-.2),Math.abs(x1-x0),Y(-.63)-Y(-.2));}
 c.strokeStyle='rgba(90,80,70,.5)';c.lineWidth=1.2;
 c.beginPath();c.moveTo(X(-.075),Y(-.005));c.quadraticCurveTo(X(0),Y(-.075),X(.075),Y(-.005));c.stroke();
 c.beginPath();c.moveTo(X(-.08),Y(-.03));c.quadraticCurveTo(X(0),Y(-.1),X(.08),Y(-.03));c.stroke();
 for(const sg of [-1,1]){c.beginPath();c.moveTo(X(sg*.2),Y(-.05));c.lineTo(X(sg*.19),Y(-.23));c.stroke();c.beginPath();c.moveTo(X(sg*.193),Y(-.55));c.lineTo(X(sg*.278),Y(-.535));c.stroke();}
 if(front){
  c.beginPath();c.moveTo(X(.04),Y(-.07));c.lineTo(X(.1),Y(-.12));c.lineTo(X(.1),Y(-.76));c.stroke();
  for(let k=0;k<5;k++)for(const bx of [-.05,.06]){const x=X(bx),y=Y(-.16-k*.11);c.fillStyle='#1d1c1b';c.beginPath();c.arc(x,y,3.2,0,7);c.fill();c.fillStyle='rgba(255,255,255,.35)';c.beginPath();c.arc(x-1,y-1,1,0,7);c.fill();}
  text(c,'SOLAVITA',X(-.13),Y(-.2),`bold 7px ${SANS}`,'#a8823f',40);
 }else{c.beginPath();c.moveTo(X(-.2),Y(-.13));c.quadraticCurveTo(X(0),Y(-.15),X(.2),Y(-.13));c.stroke();c.beginPath();c.moveTo(X(0),Y(-.14));c.lineTo(X(0),Y(-.76));c.stroke();}
 c.beginPath();c.moveTo(X(-.205),Y(-.74));c.lineTo(X(.205),Y(-.74));c.stroke();
}
/** Bib apron in canvas twill: top-stitched edge, split front pocket, leather strap tabs. */
function apronPrint(c:Ctx,w:number,h:number,r:Rnd,base:string){
 const X=(x:number)=>GX(x,w),Y=(y:number)=>GY(y,h);
 c.fillStyle=base;c.fillRect(0,0,w,h);fibres(c,w,h,r,900,'#fff',true);grain(c,w,h,r,1500,.08,.05);
 c.strokeStyle='rgba(255,255,255,.045)';c.lineWidth=1;for(let k=-h;k<w;k+=4){c.beginPath();c.moveTo(k,0);c.lineTo(k+h,h);c.stroke();}
 c.setLineDash([3,2]);c.strokeStyle='rgba(230,210,170,.6)';
 c.beginPath();APRON.forEach(([a,b],k)=>{const x=X(a*.93),y=Y(b*.97-.012);if(k)c.lineTo(x,y);else c.moveTo(x,y);});c.closePath();c.stroke();
 c.strokeRect(X(-.17),Y(-.48),X(.17)-X(-.17),Y(-.64)-Y(-.48));c.beginPath();c.moveTo(X(0),Y(-.48));c.lineTo(X(0),Y(-.64));c.stroke();c.setLineDash([]);
 c.fillStyle='#8a5a32';for(const sg of [-1,1])c.fillRect(X(sg*.105)-4,Y(-.03),8,Y(-.1)-Y(-.03));
}
/** Herringbone weave of a throw, with a darker stripe near one edge. */
function throwWeave(c:Ctx,w:number,h:number,r:Rnd,col:string){c.fillStyle=col;c.fillRect(0,0,w,h);c.lineWidth=1.3;
 for(let y=-6;y<h;y+=5)for(let x=0;x<w;x+=9){const up=Math.floor(x/9)%2===0;c.strokeStyle=r()<.5?'rgba(0,0,0,.13)':'rgba(255,255,255,.12)';c.beginPath();c.moveTo(x,y+(up?6:0));c.lineTo(x+9,y+(up?0:6));c.stroke();}
 grain(c,w,h,r,Math.ceil(w*h/18),.06,.05);c.fillStyle='rgba(40,25,15,.22)';c.fillRect(0,h*.1,w,7);c.fillRect(0,h*.1+11,w,2);}
/** Front edge of folded linen: `layers` rounded folds, lit on top and shaded underneath. */
function foldFront(c:Ctx,w:number,h:number,r:Rnd,col:string,layers:number,woven:boolean){
 if(woven)throwWeave(c,w,h,r,col);else{c.fillStyle=col;c.fillRect(0,0,w,h);for(let i=0;i<w*h/2.2;i++){c.fillStyle=r()<.5?`rgba(0,0,0,${.05+r()*.07})`:`rgba(255,255,255,${.05+r()*.08})`;c.beginPath();c.arc(r()*w,r()*h,.8+r()*.9,0,7);c.fill();}}
 const lh=h/layers;
 for(let k=0;k<layers;k++){const y=k*lh,g=c.createLinearGradient(0,y,0,y+lh);g.addColorStop(0,'rgba(255,255,255,.2)');g.addColorStop(.3,'rgba(255,255,255,0)');g.addColorStop(.75,'rgba(0,0,0,.06)');g.addColorStop(1,'rgba(0,0,0,.34)');c.fillStyle=g;c.fillRect(0,y,w,lh);}
 c.strokeStyle='rgba(0,0,0,.32)';c.lineWidth=1.2;const ph=r()*6;
 for(let k=1;k<layers;k++){c.beginPath();for(let x=0;x<=w;x+=8){const y=k*lh+Math.sin(x*.045+k*2.1+ph)*1.3;x?c.lineTo(x,y):c.moveTo(x,y);}c.stroke();}
 const e=c.createLinearGradient(0,0,w,0);e.addColorStop(0,'rgba(0,0,0,.2)');e.addColorStop(.07,'rgba(0,0,0,0)');e.addColorStop(.93,'rgba(0,0,0,0)');e.addColorStop(1,'rgba(0,0,0,.2)');c.fillStyle=e;c.fillRect(0,0,w,h);}
function rollEnd(c:Ctx,w:number,h:number,r:Rnd,col:string){terry(c,w,h,r,col);c.strokeStyle='rgba(0,0,0,.28)';c.lineWidth=2;c.beginPath();for(let a=0;a<6*Math.PI;a+=.15){const rr=3+a*2.3,x=w/2+Math.cos(a)*rr,y=h/2+Math.sin(a)*rr;a?c.lineTo(x,y):c.moveTo(x,y);}c.stroke();}
function food(c:Ctx,w:number,h:number,r:Rnd,k:typeof FOODS[number]){
 const spec={beans:['#3a2214','#5a3620','#1e1009'],tea:['#4a4a2a','#6b6a3a','#2a2a18'],rice:['#e9e3d2','#fffdf6','#cfc6b0'],pepper:['#2a2522','#4a403a','#141110'],chili:['#a8281a','#d04a2a','#6a160e'],turmeric:['#d39a1c','#f0bf3a','#9a6a10'],salt:['#e6cfc8','#fff6f2','#c9a9a0']}[k];
 c.fillStyle=spec[0];c.fillRect(0,0,w,h);for(let i=0;i<w*h/6;i++){c.fillStyle=r()<.5?spec[1]:spec[2];c.beginPath();c.ellipse(r()*w,r()*h,1+r()*(k==='beans'?3.5:k==='tea'?2.6:1.6),1+r()*1.4,r()*3,0,7);c.fill();}}

function cells():Cell[]{
 const out:Cell[]=[];const def=(name:string,w:number,h:number,bg:string,draw:Draw)=>{out.push({name,w,h,bg,draw});};
 for(let i=0;i<36;i++)def('spine'+i,40,320,CLOTH[i%CLOTH.length],(c,w,h,r)=>spine(c,w,h,r,i));
 for(let i=0;i<6;i++)def('bind'+i,48,320,BIND[i],(c,w,h,r)=>binder(c,w,h,r,i));
 for(let i=0;i<2;i++)def('sack'+i,224,320,'#efece3',(c,w,h,r)=>sackPrint(c,w,h,r,i));
 for(let i=0;i<6;i++)def('cover'+i,160,224,'#d9cdb2',(c,w,h,r)=>cover(c,w,h,r,i));
 for(let i=0;i<3;i++)def('bag'+i,160,224,KRAFT,(c,w,h,r)=>bagLabel(c,w,h,r,i));
 for(let i=0;i<8;i++)def('box'+i,288,208,KRAFT,(c,w,h,r)=>boxFront(c,w,h,r,i));
 for(let i=0;i<8;i++)def('boxs'+i,208,208,KRAFT,(c,w,h,r)=>boxSide(c,w,h,r,i));
 def('boxtop',208,208,KRAFT,(c,w,h,r)=>{fibres(c,w,h,r,500,'#5a3a1a');grain(c,w,h,r,1000,.08,.05);c.fillStyle='rgba(0,0,0,.35)';c.fillRect(w/2-1,0,2,h);const g=c.createLinearGradient(w/2-26,0,w/2+26,0);g.addColorStop(0,'rgba(196,150,90,.0)');g.addColorStop(.08,'rgba(210,170,110,.75)');g.addColorStop(.5,'rgba(235,205,150,.8)');g.addColorStop(.92,'rgba(210,170,110,.75)');g.addColorStop(1,'rgba(196,150,90,0)');c.fillStyle=g;c.fillRect(w/2-26,0,52,h);});
 for(let i=0;i<2;i++)def('arch'+i,288,208,'#eeebe3',(c,w,h,r)=>{grain(c,w,h,r,900,.05,.05);c.fillStyle='#1d1c1b';c.fillRect(0,0,w,26);text(c,'HỒ SƠ LƯU TRỮ',w/2,13,`bold 12px ${SANS}`,'#eeebe3');c.fillStyle='#fffdf7';c.fillRect(w*.2,h*.34,w*.6,h*.38);c.strokeStyle='#1d1c1b';c.strokeRect(w*.2,h*.34,w*.6,h*.38);text(c,i?'KẾ TOÁN 2025':'HỢP ĐỒNG 2024',w/2,h*.53,`17px ${HAND}`,'#1f2b44',w*.55);c.fillStyle='rgba(0,0,0,.45)';rrect(c,w/2-22,h*.8,44,14,7);c.fill();});
 def('archs',208,208,'#eeebe3',(c,w,h,r)=>{grain(c,w,h,r,700,.05,.05);c.fillStyle='#1d1c1b';c.fillRect(0,0,w,26);text(c,'A4 · 80 mm',w/2,h*.6,`12px ${SANS}`,'#55524c');});
 def('cratetop',288,208,'#2b1513',(c,w,h,r)=>crateTop(c,w,h,r));
 def('packtop',288,208,'#cfdbe3',(c,w,h,r)=>packTop(c,w,h,r));
 def('weave',192,192,'#b48a55',(c,w,h,r)=>weavePattern(c,w,h,r,'#b48a55',false));
 def('weavein',192,192,'#6e4f2e',(c,w,h,r)=>weavePattern(c,w,h,r,'#7a5a36',true));
 for(let i=0;i<2;i++)def('jug'+i,160,192,'#f4f6f8',(c,w,h,r)=>jugLabel(c,w,h,r,i));
 for(let i=0;i<6;i++)def('liq'+i,160,176,'#151311',(c,w,h,r)=>liquorLabel(c,w,h,r,i));
 for(let i=0;i<10;i++)def('wine'+i,224,160,'#efe7d4',(c,w,h,r)=>wineLabel(c,w,h,r,i));
 for(let i=0;i<6;i++)def('sauce'+i,224,160,'#b3191b',(c,w,h,r)=>sauceLabel(c,w,h,r,i));
 for(let i=0;i<3;i++)def('tub'+i,224,160,'#f2f1ec',(c,w,h,r)=>tubLabel(c,w,h,r,i));
 for(let i=0;i<5;i++)def('can'+i,448,160,'#c0281c',(c,w,h,r)=>canLabel(c,w,h,r,i));
 def('crate',288,160,'#b3261e',(c,w,h,r)=>cratePrint(c,w,h,r));
 def('pack',288,160,'#dfe8ee',(c,w,h,r)=>packSide(c,w,h,r));
 for(let i=0;i<4;i++)def('syrup'+i,160,128,'#2c1a10',(c,w,h,r)=>syrupLabel(c,w,h,r,i));
 for(let i=0;i<4;i++)def('spa'+i,160,128,'#f4efe4',(c,w,h,r)=>spaLabel(c,w,h,r,i));
 const TERRY=['#f2efe8','#e6dac2','#b7c0a4','#cfc8bd'],THROW=['#cbbfa6','#8a8f7a','#b89a7a','#e6dccb'];
 for(let i=0;i<4;i++)def('terry'+i,128,128,TERRY[i],(c,w,h,r)=>terry(c,w,h,r,TERRY[i]));
 for(let i=0;i<4;i++)def('ttop'+i,256,160,TERRY[i],(c,w,h,r)=>terry(c,w,h,r,TERRY[i]));
 for(let i=0;i<4;i++)def('tfold'+i,256,56,TERRY[i],(c,w,h,r)=>foldFront(c,w,h,r,TERRY[i],3,false));
 for(let i=0;i<4;i++)def('btop'+i,256,160,THROW[i],(c,w,h,r)=>throwWeave(c,w,h,r,THROW[i]));
 // Garments: transparent outside the cut, so their skins are alpha-tested to the outline.
 def('jacket',192,256,'rgba(0,0,0,0)',(c,w,h,r)=>{jacketPrint(c,w,h,r);cutOut(c,w,h,JACKET);});
 def('jacketb',192,256,'rgba(0,0,0,0)',(c,w,h,r)=>{jacketPrint(c,w,h,r,false);cutOut(c,w,h,JACKET);});
 def('glow',64,128,'rgba(0,0,0,0)',(c,w,h)=>{const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'rgba(255,240,220,.85)');g.addColorStop(.12,'rgba(255,236,210,.5)');g.addColorStop(.45,'rgba(255,230,200,.16)');g.addColorStop(1,'rgba(255,230,200,0)');c.fillStyle=g;c.fillRect(0,0,w,h);
  c.globalCompositeOperation='destination-in';const e=c.createLinearGradient(0,0,w,0);e.addColorStop(0,'rgba(0,0,0,0)');e.addColorStop(.12,'rgba(0,0,0,1)');e.addColorStop(.88,'rgba(0,0,0,1)');e.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=e;c.fillRect(0,0,w,h);c.globalCompositeOperation='source-over';});
 const APR=APR_COL;
 for(let i=0;i<3;i++)def('apron'+i,192,256,'rgba(0,0,0,0)',(c,w,h,r)=>{apronPrint(c,w,h,r,APR[i]);cutOut(c,w,h,APRON);});
 for(let i=0;i<4;i++)def('bfold'+i,256,64,THROW[i],(c,w,h,r)=>foldFront(c,w,h,r,THROW[i],4,true));
 for(let i=0;i<6;i++)def('jar'+i,176,112,'#efe6d0',(c,w,h,r)=>jarLabel(c,w,h,r,i));
 def('ream',256,112,'#f7f6f2',(c,w,h,r)=>{grain(c,w,h,r,400,.03,.05);c.fillStyle='#1f4f9a';c.fillRect(0,h*.62,w,h*.2);text(c,'GIẤY A4',w*.3,h*.36,`bold 22px ${SANS}`,'#1f4f9a');text(c,'500 TỜ · 70 gsm',w*.7,h*.36,`12px ${SANS}`,'#1f4f9a');text(c,'MULTIPURPOSE',w/2,h*.72,`bold 10px ${SANS}`,'#fff');});
 for(let i=0;i<2;i++)def('water'+i,320,96,'#1f4f9a',(c,w,h,r)=>{const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,i?'#2a8a6a':'#2f6db5');g.addColorStop(1,i?'#1a5a44':'#1a3f7a');c.fillStyle=g;c.fillRect(0,0,w,h);for(const ox of [0,w/2]){text(c,i?'SODA':'NƯỚC KHOÁNG',ox+w/4,h*.42,`bold 16px ${SANS}`,'#fff',w/2-20);text(c,'500 ml',ox+w/4,h*.72,`10px ${SANS}`,'#d8e8ff');}grain(c,w,h,r,400,.05,.06);});
 for(let i=0;i<4;i++)def('roll'+i,96,96,TERRY[i],(c,w,h,r)=>rollEnd(c,w,h,r,TERRY[i]));
 def('sackplain',96,96,'#efece3',(c,w,h,r)=>{c.strokeStyle='rgba(0,0,0,.08)';for(let y=0;y<h;y+=4){c.beginPath();c.moveTo(0,y);c.lineTo(w,y+2);c.stroke();}for(let x=0;x<w;x+=4){c.beginPath();c.moveTo(x,0);c.lineTo(x+2,h);c.stroke();}grain(c,w,h,r,300,.06,.05);});
 def('tubplain',96,96,'#f2f1ec',(c,w,h,r)=>grain(c,w,h,r,300,.04,.08));
 def('kraft',96,96,KRAFT,(c,w,h,r)=>{fibres(c,w,h,r,200,'#5a3a1a');grain(c,w,h,r,400,.08,.05);});
 for(const f of FOODS)def('food:'+f,64,64,'#555',(c,w,h,r)=>food(c,w,h,r,f));
 def('pages',64,64,'#ece3cf',(c,w,h,r)=>{for(let x=0;x<w;x++){c.fillStyle=`rgba(120,100,70,${.03+r()*.1})`;c.fillRect(x,0,1,h);}});
 def('pagestop',64,64,'#ece3cf',(c,w,h,r)=>{for(let x=0;x<w;x++){c.fillStyle=`rgba(120,100,70,${.03+r()*.1})`;c.fillRect(x,0,1,h);}c.fillStyle='#3a2c22';c.fillRect(0,0,4,h);c.fillRect(w-4,0,4,h);c.fillRect(0,h-5,w,5);});
 for(let i=0;i<CLOTH.length;i++)def('cloth'+i,24,24,CLOTH[i],(c,w,h,r)=>cloth(c,w,h,r,lum(CLOTH[i])>.62));
 for(let i=0;i<6;i++)def('bindside'+i,24,24,BIND[i],(c,w,h,r)=>grain(c,w,h,r,120,.06,.08));
 return out;
}

let atlas:{tex:T.CanvasTexture;rects:Map<string,Rect>}|null=null;
function getAtlas(){
 if(atlas)return atlas;
 const cv=document.createElement('canvas');cv.width=AW;cv.height=AH;const c=cv.getContext('2d')!;
 const rects=new Map<string,Rect>();let px=0,py=0,rowH=0;
 for(const cell of cells()){
  const w=cell.w+PAD*2,h=cell.h+PAD*2;if(px+w>AW){px=0;py+=rowH;rowH=0;}
  if(py+h>AH){console.warn('props: print atlas full at',cell.name);break;}
  const x=px+PAD,y=py+PAD;px+=w;rowH=Math.max(rowH,h);
  c.save();c.fillStyle=cell.bg;c.fillRect(x-PAD,y-PAD,w,h);c.translate(x,y);c.beginPath();c.rect(0,0,cell.w,cell.h);c.clip();
  try{cell.draw(c,cell.w,cell.h,rng(hashStr(cell.name)));}catch(e){console.warn('props: print',cell.name,e);}c.restore();
  rects.set(cell.name,[(x+.5)/AW,1-(y+cell.h-.5)/AH,(x+cell.w-.5)/AW,1-(y+.5)/AH]);
 }
 const tex=new T.CanvasTexture(cv);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8;tex.minFilter=T.LinearMipmapLinearFilter;tex.generateMipmaps=true;
 atlas={tex,rects};return atlas;
}
/** Atlas rectangle of a print by name (turned a quarter when rot). */
export function R(name:string,rot=false):Rect{const r=getAtlas().rects.get(name)||getAtlas().rects.get('kraft')!;return rot?[...r.slice(0,4),1]:r;}

/* ---------------- materials ---------------- */

const mats=new Map<string,T.MeshStandardMaterial>();
export const isPropToken=(c:string)=>/^p[rglmcpw]:/.test(c);
const PRINTED:Record<string,(map:T.Texture)=>T.Material>={
 paper:map=>new T.MeshStandardMaterial({map,roughness:.62}),
 card:map=>new T.MeshStandardMaterial({map,roughness:.92}),
 gloss:map=>new T.MeshPhysicalMaterial({map,roughness:.3,clearcoat:.7,clearcoatRoughness:.12}),
 cloth:map=>new T.MeshPhysicalMaterial({map,roughness:.82,sheen:.35,sheenRoughness:.6,sheenColor:new T.Color('#ffffff')}),
 tin:map=>new T.MeshStandardMaterial({map,roughness:.32,metalness:.5}),
 plastic:map=>new T.MeshPhysicalMaterial({map,roughness:.42,clearcoat:.25,clearcoatRoughness:.3}),
 terry:map=>new T.MeshPhysicalMaterial({map,roughness:1,sheen:.6,sheenRoughness:.8,sheenColor:new T.Color('#ffffff')}),
 weave:map=>new T.MeshStandardMaterial({map,roughness:.78}),
 // Hanging garments: cut to the print's outline by alpha test (shadows follow the same cut).
 garment:map=>new T.MeshPhysicalMaterial({map,alphaTest:.5,roughness:.86,sheen:.3,sheenRoughness:.6,sheenColor:new T.Color('#ffffff')}),
 // Light spilling down a back panel from a shelf LED: added on top, casts nothing.
 glow:map=>{const m=new T.MeshBasicMaterial({map,color:'#ffdcae',transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false});m.userData.noShadow=true;return m;},
};
export function propMaterial(token:string):T.MeshStandardMaterial{
 let m=mats.get(token);if(m)return m;
 const k=token.slice(0,2),v=token.slice(3);
 if(k==='pr')m=(PRINTED[v]||PRINTED.paper)(getAtlas().tex) as T.MeshStandardMaterial;
 else if(k==='pg'){const col=new T.Color(v),clear=col.getHSL({h:0,s:0,l:0}).l>.85;
  m=lodGlass(new T.MeshPhysicalMaterial({color:clear?'#ffffff':col.clone().lerp(new T.Color('#ffffff'),.1),transmission:clear?1:.88,roughness:.03,thickness:.008,ior:1.5,
   attenuationColor:clear?new T.Color('#ffffff'):col,attenuationDistance:clear?Infinity:.03,specularIntensity:1,clearcoat:.6,clearcoatRoughness:.02,envMapIntensity:1.8}),clear?.28:.86);}
 // The drink inside is opaque: drawn before the glass, so the two never fight over sorting.
 else if(k==='pl')m=new T.MeshPhysicalMaterial({color:v,roughness:.12,clearcoat:.4,emissive:new T.Color(v).multiplyScalar(.12)});
 else if(k==='pm')m=new T.MeshStandardMaterial({color:v,metalness:1,roughness:.3});
 else if(k==='pc')m=new T.MeshPhysicalMaterial({color:v,roughness:.28,clearcoat:1,clearcoatRoughness:.06});
 else if(k==='pp')m=new T.MeshStandardMaterial({color:v,roughness:.48});
 else m=new T.MeshStandardMaterial({color:v,roughness:.88});
 mats.set(token,m);return m;
}

/** Merge-by-token builder for props placed outside the furniture builder (equipment racks). */
export class PropBuilder implements Sink{
 parts=new Map<string,T.BufferGeometry[]>();
 add2(g:T.BufferGeometry,p:number[],c:string,r:number[]=[0,0,0]){if(g.index){const o=g;g=g.toNonIndexed();o.dispose();}
  g.applyMatrix4(new T.Matrix4().compose(new T.Vector3(p[0],p[1],p[2]),new T.Quaternion().setFromEuler(new T.Euler(r[0],r[1],r[2])),new T.Vector3(1,1,1)));
  if(!this.parts.has(c))this.parts.set(c,[]);this.parts.get(c)!.push(g);}
 finish(){const group=new T.Group();group.name='props';
  for(const [c,list] of this.parts){const geo=mergeGeometries(list);list.forEach(g=>g.dispose());if(!geo)continue;const mat=propMaterial(c),mesh=new T.Mesh(geo,mat);mesh.castShadow=!c.startsWith('pg:')&&!mat.userData.noShadow;mesh.receiveShadow=true;group.add(mesh);}
  return group;}
}

/* ---------------- geometry ---------------- */

function remap(g:T.BufferGeometry,r:Rect,from?:[number,number,number,number]){const uv=g.getAttribute('uv') as T.BufferAttribute;
 for(let i=0;i<uv.count;i++){let u=uv.getX(i),v=uv.getY(i);if(from){u=(u-from[0])/(from[2]-from[0]);v=(v-from[1])/(from[3]-from[1]);}if(r[4]){const t=u;u=v;v=1-t;}uv.setXY(i,r[0]+u*(r[2]-r[0]),r[1]+v*(r[3]-r[1]));}
 uv.needsUpdate=true;return g;}
/** Box with a print per face, in BoxGeometry order: +x, -x, +y, -y, +z (front), -z. */
function printedBox(w:number,h:number,d:number,faces:Rect[],radius=0){
 const src:T.BufferGeometry=radius>0?new RoundedBoxGeometry(w,h,d,2,Math.min(radius,w/2,h/2,d/2)):new T.BoxGeometry(w,h,d);
 const g=src.index?src.toNonIndexed():src;if(g!==src)src.dispose();
 const uv=g.getAttribute('uv') as T.BufferAttribute,per=uv.count/6;
 for(let i=0;i<uv.count;i++){const f=faces[Math.min(5,Math.floor(i/per))];let u=uv.getX(i),v=uv.getY(i);if(f[4]){const t=u;u=v;v=1-t;}uv.setXY(i,f[0]+u*(f[2]-f[0]),f[1]+v*(f[3]-f[1]));}
 uv.needsUpdate=true;g.clearGroups();return g;}
const lathe=(pts:number[][],seg=40)=>new T.LatheGeometry(pts.map(([r,y])=>new T.Vector2(r,y)),seg);
/** Open cylinder strip of arc `arc` centred on +z, printed with r. */
const band=(rad:number,h:number,arc:number,r:Rect,seg=28)=>remap(new T.CylinderGeometry(rad,rad,h,seg,1,true,-arc/2,arc),r);
const cyl=(rt:number,rb:number,h:number,seg=28)=>new T.CylinderGeometry(rt,rb,h,seg);
function radiusAt(prof:number[][],y:number){for(let i=1;i<prof.length;i++){const a=prof[i-1],b=prof[i];if((a[1]-y)*(b[1]-y)<=0&&a[1]!==b[1])return a[0]+(b[0]-a[0])*(y-a[1])/(b[1]-a[1]);}return prof[1][0];}
function taper(g:T.BufferGeometry,k:number){const p=g.getAttribute('position') as T.BufferAttribute;let y0=Infinity,y1=-Infinity;for(let i=0;i<p.count;i++){y0=Math.min(y0,p.getY(i));y1=Math.max(y1,p.getY(i));}
 for(let i=0;i<p.count;i++){const t=(p.getY(i)-y0)/(y1-y0||1),s=1+(k-1)*(1-t);p.setX(i,p.getX(i)*s);p.setZ(i,p.getZ(i)*s);}p.needsUpdate=true;g.computeVertexNormals();return g;}

/* ---------------- pieces ---------------- */

const PROFILES:Record<string,number[][]>={
 bordeaux:[[0,.003],[.03,0],[.036,.003],[.0375,.012],[.0375,.198],[.0362,.21],[.032,.221],[.025,.231],[.018,.239],[.015,.25],[.0145,.284],[.0158,.287],[.0158,.30],[0,.30]],
 burgundy:[[0,.003],[.034,0],[.0395,.004],[.0405,.014],[.0405,.15],[.039,.175],[.034,.2],[.026,.222],[.019,.24],[.0155,.256],[.015,.286],[.0165,.289],[.0165,.30],[0,.30]],
 sparkling:[[0,.004],[.038,0],[.044,.005],[.045,.016],[.045,.16],[.043,.185],[.036,.212],[.027,.235],[.02,.255],[.0165,.27],[.0158,.292],[.0175,.296],[.0175,.305],[0,.305]],
 gin:[[0,.003],[.036,0],[.04,.004],[.0405,.012],[.0405,.2],[.039,.212],[.03,.224],[.018,.234],[.0155,.242],[.015,.27],[0,.27]],
 sauce:[[0,.002],[.028,0],[.032,.003],[.033,.01],[.033,.15],[.031,.165],[.024,.182],[.016,.2],[.0125,.215],[.012,.232],[0,.232]],
 oil:[[0,.002],[.038,0],[.042,.004],[.042,.09],[.036,.11],[.036,.13],[.042,.15],[.042,.205],[.034,.225],[.02,.24],[.017,.25],[0,.25]],
 syrup:[[0,.002],[.03,0],[.035,.003],[.036,.012],[.036,.19],[.033,.205],[.025,.22],[.016,.24],[.0135,.255],[.013,.3],[0,.3]],
 water:[[0,.002],[.028,0],[.032,.004],[.032,.03],[.03,.04],[.032,.05],[.032,.15],[.026,.175],[.015,.19],[.0135,.2],[0,.2]],
 dropper:[[0,.001],[.018,0],[.021,.002],[.021,.062],[.017,.072],[.0095,.078],[.0095,.084],[0,.084]],
 pump:[[0,.002],[.026,0],[.03,.003],[.03,.12],[.024,.132],[.012,.138],[.012,.146],[0,.146]],
 mini:[[0,.001],[.012,0],[.015,.002],[.015,.055],[.012,.066],[.0065,.075],[.006,.088],[0,.088]],
};
interface Bottle{p:string;glass:string;liquid?:string;fill?:number;label?:Rect;ly?:[number,number];arc?:number;paper?:string;close:'foil'|'cap'|'cork'|'pump'|'dropper'|'none';cc:string;k?:number}
/** A bottle standing at (x, y, z): lathe glass, the drink inside, paper label towards +z, closure. */
export function bottle(s:Sink,x:number,y:number,z:number,b:Bottle,ry=0){
 const k=b.k??1,prof=PROFILES[b.p].map(([r,h])=>[r*k,h*k]),H=prof[prof.length-1][1],rot=[0,ry,0];
 s.add2(lathe(prof,40),[x,y,z],b.glass,rot);
 if(b.liquid){const top=H*(b.fill??.78),inner=prof.filter(q=>q[1]>.008*k&&q[1]<top).map(([r,h])=>[Math.max(.001,r*.9-.0012),h]);inner.unshift([0,.006*k],[radiusAt(prof,.006*k)*.88,.006*k]);inner.push([radiusAt(prof,top)*.9-.0012,top],[0,top]);s.add2(lathe(inner,28),[x,y,z],b.liquid,rot);}
 if(b.label&&b.ly){const y0=b.ly[0]*k,y1=b.ly[1]*k,rr=radiusAt(prof,(y0+y1)/2)+.0009;s.add2(band(rr,y1-y0,b.arc??2.2,b.label),[x,y+(y0+y1)/2,z],b.paper??'pr:paper',rot);}
 const nr=radiusAt(prof,H-.004*k);
 if(b.close==='foil'){const len=.055*k;s.add2(cyl(nr+.0012,radiusAt(prof,H-len)+.0012,len,24),[x,y+H-len/2+.0006,z],b.cc,rot);}
 else if(b.close==='cap')s.add2(cyl(nr+.002,nr+.002,.022*k,24),[x,y+H+.009*k,z],b.cc,rot);
 else if(b.close==='cork'){s.add2(cyl(nr*.98,nr*.98,.01,20),[x,y+H+.004,z],'pw:#b08a5a',rot);s.add2(cyl(nr+.004,nr+.004,.014,20),[x,y+H+.015,z],b.cc,rot);}
 else if(b.close==='pump'){s.add2(cyl(nr+.003,nr+.003,.018,20),[x,y+H+.008,z],b.cc,rot);s.add2(cyl(.004,.004,.03,10),[x,y+H+.03,z],b.cc,rot);s.add2(new T.BoxGeometry(.012,.014,.04),[x,y+H+.048,z+.012],b.cc,rot);}
 else if(b.close==='dropper'){s.add2(cyl(nr+.003,nr+.003,.016,20),[x,y+H+.007,z],'pp:#1b1b1b',rot);const bulb=new T.SphereGeometry(.009,14,10);bulb.scale(1,1.6,1);s.add2(bulb,[x,y+H+.025,z],b.cc,rot);}
 return H+.02*k;
}
const FOILS=['pm:#6e1c20','pm:#b8963c','pm:#1d1c1b','pm:#d4cfc2','pm:#24385a'];
export function wineBottle(s:Sink,x:number,y:number,z:number,i:number,ry=0){
 const glass=['pg:#1d3a22','pg:#2f3d1c','pg:#3b2412','pg:#f2f5f0','pg:#163020'][i%5],clear=i%5===3;
 return bottle(s,x,y,z,{p:['bordeaux','burgundy','bordeaux','sparkling'][i%4],glass,liquid:clear?(i%2?'pl:#e3b79a':'pl:#e2cf8a'):undefined,fill:.8,label:R('wine'+(i%10)),ly:[.06,.15],arc:2.1,close:'foil',cc:FOILS[(i*3)%5]},ry);
}
function liquor(s:Sink,x:number,y:number,z:number,i:number,ry=0){
 if(i%6===0||i%6===4){// square shouldered bottle: whisky / rum
  const body=new RoundedBoxGeometry(.082,.17,.082,2,.008);s.add2(body,[x,y+.087,z],'pg:#f4f1ea',[0,ry,0]);
  s.add2(new RoundedBoxGeometry(.07,.13,.07,2,.006),[x,y+.07,z],i%6?'pl:#8a3f12':'pl:#a8601c',[0,ry,0]);
  s.add2(lathe([[.0001,0],[.04,0],[.016,.03],[.015,.06],[0,.06]],24),[x,y+.172,z],'pg:#f4f1ea',[0,ry,0]);
  s.add2(cyl(.019,.019,.022,20),[x,y+.24,z],'pw:#3a2a1c',[0,ry,0]);
  const lab=new T.PlaneGeometry(.066,.072);remap(lab,R('liq'+i%6));const c=Math.cos(ry),sn=Math.sin(ry);s.add2(lab,[x+sn*.0425,y+.085,z+c*.0425],'pr:paper',[0,ry,0]);return .26;}
 return bottle(s,x,y,z,{p:'gin',glass:'pg:#f3f6f4',liquid:i%6===1?'pl:#ece3c8':i%6===2?'pl:#d98a7a':undefined,fill:.82,label:R('liq'+i%6),ly:[.05,.14],arc:2.3,close:i%6===1?'cork':'cap',cc:i%6===3?'pm:#c9c9c4':'pm:#2a2622'},ry);
}
function syrupBottle(s:Sink,x:number,y:number,z:number,i:number,ry=0){return bottle(s,x,y,z,{p:'syrup',glass:'pg:#f3f6f4',liquid:['pl:#7a3a0e','pl:#e4d29a','pl:#6a3a18','pl:#c2ca6a'][i%4],fill:.83,label:R('syrup'+i%4),ly:[.07,.16],arc:2.4,close:'cap',cc:'pp:#1b1b1b'},ry);}
function sauceBottle(s:Sink,x:number,y:number,z:number,i:number,ry=0){
 const spec=[{p:'sauce',glass:'pg:#f3f6f4',liquid:'pl:#8a4a14',cc:'pp:#b3191b'},{p:'sauce',glass:'pg:#f3f6f4',liquid:'pl:#2a120a',cc:'pp:#d9a92a'},{p:'sauce',glass:'pp:#c0281c',cc:'pp:#2f7a3a',k:.86},{p:'oil',glass:'pg:#f6f4e6',liquid:'pl:#d9a520',cc:'pp:#2f7a3a'},{p:'sauce',glass:'pg:#3b2412',cc:'pp:#1b1b1b',k:.8},{p:'sauce',glass:'pg:#f3f6f4',liquid:'pl:#e9e0c0',cc:'pp:#2f6db5'}][i%6];
 return bottle(s,x,y,z,{...spec,fill:.8,label:R('sauce'+i%6),ly:spec.p==='oil'?[.15,.2]:[.05,.13],arc:2.4,close:'cap'},ry);
}
function spaBottle(s:Sink,x:number,y:number,z:number,i:number,ry=0){return bottle(s,x,y,z,{p:i%2?'pump':'dropper',glass:'pg:#5a2a08',label:R('spa'+i%4),ly:i%2?[.035,.1]:[.018,.058],arc:2.6,close:i%2?'pump':'dropper',cc:i%2?'pp:#1b1b1b':'pp:#2a2622',k:i%2?1:1.15},ry);}
function waterBottle(s:Sink,x:number,y:number,z:number,i:number,ry=0){return bottle(s,x,y,z,{p:'water',glass:'pg:#f2f7fa',label:R('water'+i%2),ly:[.075,.125],arc:Math.PI*2,close:'cap',cc:i%2?'pp:#2a8a6a':'pp:#2f6db5'},ry);}
function miniBottle(s:Sink,x:number,y:number,z:number,i:number,ry=0){return bottle(s,x,y,z,{p:'mini',glass:i%3===1?'pg:#3b2412':'pg:#f3f6f4',liquid:i%3===0?'pl:#a8601c':i%3===2?'pl:#ece3c8':undefined,fill:.8,label:R('liq'+i%6),ly:[.018,.05],arc:2.4,close:'cap',cc:'pm:#2a2622'},ry);}
/** Glass jar with a printed label, something inside, metal lid. */
function jar(s:Sink,x:number,y:number,z:number,rad:number,h:number,lab:number,content:typeof FOODS[number],lid:string,ry=0){
 s.add2(lathe([[0,.002],[rad*.9,0],[rad,.006],[rad,h*.86],[rad*.94,h*.9],[rad*.9,h*.93],[0,h*.93]],32),[x,y,z],'pg:#f5f8f6',[0,ry,0]);
 s.add2(remap(cyl(rad*.9,rad*.9,h*.66,24),R('food:'+content)),[x,y+h*.34,z],'pr:card');
 s.add2(cyl(rad*.95,rad*.95,h*.09,28),[x,y+h*.955,z],lid);
 s.add2(band(rad+.0009,h*.36,2.1,R('jar'+lab)),[x,y+h*.46,z],'pr:paper',[0,ry,0]);
}
function can(s:Sink,x:number,y:number,z:number,i:number,rad=.037,h=.11){
 s.add2(remap(new T.CylinderGeometry(rad,rad,h*.94,36,1,true,-Math.PI,Math.PI*2),R('can'+i%5)),[x,y+h/2,z],'pr:tin');
 for(const t of [0,1])s.add2(cyl(rad*.97,rad*.97,h*.03,32),[x,y+(t?h-h*.015:h*.015),z],'pm:#cfcfca');
}
/** Book standing spine-out at (x, y, z); lean > 0 tips it left about its bottom-left edge (x is then that edge). */
export function standingBook(s:Sink,x:number,y:number,z:number,t:number,h:number,dp:number,k:number,lean=0){
 const c=R('cloth'+(k%CLOTH.length)),pg=R('pages'),pr=R('pages',true);
 const g=printedBox(t,h,dp,[c,c,R('pagestop'),pg,R('spine'+(k%36)),pr],.0016);
 if(lean){g.translate(t/2,h/2,0);g.rotateZ(lean);s.add2(g,[x,y,z],'pr:cloth');}else s.add2(g,[x,y+h/2,z],'pr:cloth');
}
function lyingBook(s:Sink,x:number,y:number,z:number,L:number,t:number,dp:number,k:number,ry=0){
 const c=R('cloth'+(k%CLOTH.length)),pr=R('pages',true);
 s.add2(printedBox(L,t,dp,[pr,pr,R('cover'+(k%6),true),c,R('spine'+(k%36),true),pr],.0016),[x,y+t/2,z],'pr:cloth',[0,ry,0]);
}

/* ---------------- groups on a shelf ---------------- */

interface Shelf{s:Sink;y:number;z:number;d:number;clear:number;r:Rnd}
type Group=(c:Shelf,x:number,room:number)=>number;
const front=(c:Shelf,dp:number)=>c.z+c.d/2-dp/2-.012;

export const books:Group=(c,x,room)=>{
 const hmax=Math.min(.31,c.clear-.015);if(hmax<.13||room<.08)return 0;
 const want=Math.min(room,.14+c.r()*.36),base=Math.min(hmax,.19+c.r()*.07);let u=0,n=0;
 while(u<want){const t=.016+c.r()*.032;if(u+t>want&&n)break;const h=Math.min(hmax,base+(c.r()-.5)*.05+(c.r()<.12?.05:0)),dp=Math.min(c.d*.92,.13+c.r()*.08);
  standingBook(c.s,x+u+t/2,c.y,front(c,dp)+c.r()*.01,t,h,dp,Math.floor(c.r()*999));u+=t+.0012;n++;}
 // The last book of a run often leans on its neighbours.
 if(room-u>.1&&c.r()<.35){const t=.024,h=Math.min(hmax,base),dp=Math.min(c.d*.9,.16);standingBook(c.s,x+u+.03,c.y,front(c,dp),t,h,dp,Math.floor(c.r()*999),Math.asin(Math.min(.5,.028/h)));u+=.06;}
 return u;
};
const stack:Group=(c,x,room)=>{if(room<.26||c.clear<.1)return 0;const n=2+Math.floor(c.r()*3);let y=c.y,L=0;
 for(let i=0;i<n&&y-c.y<c.clear-.08;i++){const l=.2+c.r()*.07,t=.022+c.r()*.024,dp=Math.min(c.d*.85,.15+c.r()*.06);lyingBook(c.s,x+.14,y,front(c,dp),l,t,dp,Math.floor(c.r()*999),(c.r()-.5)*.12);y+=t;L=Math.max(L,l);}
 if(c.clear-(y-c.y)>.08&&c.r()<.6)c.s.add2(new T.SphereGeometry(.035,20,14),[x+.14,y+.035,c.z],'pm:#b8963c');
 return L+.02;};
const wine:Group=(c,x,room)=>{if(c.clear<.32)return 0;const n=Math.min(Math.floor(room/.085),2+Math.floor(c.r()*3));if(n<1)return 0;const i0=Math.floor(c.r()*99);for(let i=0;i<n;i++)wineBottle(c.s,x+.04+i*.085,c.y,front(c,.08),i0+i,(c.r()-.5)*.5);return n*.085;};
const liquorG:Group=(c,x,room)=>{if(c.clear<.29)return 0;const n=Math.min(Math.floor(room/.09),2+Math.floor(c.r()*2));if(n<1)return 0;const i0=Math.floor(c.r()*99);for(let i=0;i<n;i++)liquor(c.s,x+.045+i*.09,c.y,front(c,.09),i0+i,(c.r()-.5)*.4);return n*.09;};
const syrup:Group=(c,x,room)=>{if(c.clear<.33)return 0;const n=Math.min(Math.floor(room/.08),3+Math.floor(c.r()*2));if(n<1)return 0;const i0=Math.floor(c.r()*99);for(let i=0;i<n;i++)syrupBottle(c.s,x+.04+i*.08,c.y,front(c,.075),i0+i,(c.r()-.5)*.4);return n*.08;};
const sauce:Group=(c,x,room)=>{if(c.clear<.27)return 0;const n=Math.min(Math.floor(room/.075),2+Math.floor(c.r()*3));if(n<1)return 0;const i0=Math.floor(c.r()*99);for(let i=0;i<n;i++)sauceBottle(c.s,x+.04+i*.075,c.y,front(c,.085)-(i%2)*.05,i0+i,(c.r()-.5)*.5);return n*.075;};
const jars:Group=(c,x,room)=>{if(c.clear<.15)return 0;const n=Math.min(Math.floor(room/.1),2+Math.floor(c.r()*2));if(n<1)return 0;for(let i=0;i<n;i++){const l=Math.floor(c.r()*3);jar(c.s,x+.05+i*.1,c.y,front(c,.1),.044,.13,l,(['beans','tea','tea','rice'] as const)[l],i%2?'pm:#1d1c1b':'pm:#b0a27c',(c.r()-.5)*.3);}return n*.1;};
const spice:Group=(c,x,room)=>{if(c.clear<.1)return 0;const n=Math.min(Math.floor(room/.055),4+Math.floor(c.r()*3));if(n<2)return 0;const f=['pepper','chili','turmeric','salt'] as const;for(let i=0;i<n;i++){const j=Math.floor(c.r()*4);jar(c.s,x+.028+i*.055,c.y,front(c,.06)-(i%2)*.03,.023,.08,3+j%3,f[j],'pp:#1b1b1b');}return n*.055;};
const cans:Group=(c,x,room)=>{if(c.clear<.12||room<.16)return 0;const i=Math.floor(c.r()*4),cols=Math.min(4,Math.floor(room/.078));const two=c.clear>.25&&c.r()<.6;
 for(let k=0;k<cols;k++){can(c.s,x+.039+k*.078,c.y,front(c,.078),i);if(two&&k<cols-1)can(c.s,x+.078+k*.078,c.y+.11,front(c,.078),i);}return cols*.078;};
const tins:Group=(c,x,room)=>{if(c.clear<.16||room<.1)return 0;const n=Math.min(Math.floor(room/.095),2+Math.floor(c.r()*2));for(let k=0;k<n;k++){can(c.s,x+.045+k*.095,c.y,front(c,.09),4,.043,.14);c.s.add2(cyl(.0445,.0445,.02,32),[x+.045+k*.095,c.y+.14,front(c,.09)],'pm:#b8963c');}return n*.095;};
function cup(s:Sink,x:number,y:number,z:number,tok='pc:#f4f2ec'){s.add2(lathe([[0,.006],[.06,.01],[.062,.006],[.035,0],[0,0]],28),[x,y,z],tok);s.add2(lathe([[0,0],[.02,0],[.034,.022],[.04,.055],[.037,.056],[.03,.024],[0,.012]],28),[x,y+.008,z],tok);const h=new T.TorusGeometry(.014,.004,8,16,Math.PI);h.rotateZ(-Math.PI/2);s.add2(h,[x+.04,y+.038,z],tok);}
const cups:Group=(c,x,room)=>{if(c.clear<.1||room<.14)return 0;const n=Math.min(Math.floor(room/.13),2+Math.floor(c.r()*2));for(let k=0;k<n;k++){cup(c.s,x+.065+k*.13,c.y,front(c,.13));if(c.clear>.2&&c.r()<.5)cup(c.s,x+.065+k*.13,c.y+.066,front(c,.13));}return n*.13;};
const glassesG:Group=(c,x,room)=>{if(c.clear<.12||room<.09)return 0;const n=Math.min(Math.floor(room/.085),3+Math.floor(c.r()*2));for(let k=0;k<n;k++)c.s.add2(lathe([[0,.1],[.034,.1],[.036,.004],[.032,0],[.03,.004],[.03,.094],[0,.094]],28),[x+.042+k*.085,c.y,front(c,.08)-(k%2)*.07],'pg:#ffffff');return n*.085;};
function plateStack(s:Sink,x:number,y:number,z:number,rad:number,n:number){const sp=.0115,pts:number[][]=[[0,0],[rad*.55,0],[rad*.57,.004]];for(let i=0;i<n;i++){const b=i*sp;pts.push([rad*.96,b+.012],[rad,b+.017],[rad*.985,b+sp+.001]);}const top=n*sp+.009;pts.push([rad*.9,top-.004],[rad*.66,top-.013],[0,top-.013]);s.add2(lathe(pts,40),[x,y,z],'pc:#f4f2ec');}
const plates:Group=(c,x,room)=>{const rad=Math.min(.13,c.d*.45,room/2-.005);if(rad<.08||c.clear<.1)return 0;plateStack(c.s,x+rad,c.y,c.z,rad,Math.min(16,Math.floor((c.clear-.05)/.0115),6+Math.floor(c.r()*10)));return rad*2+.01;};
const bowls:Group=(c,x,room)=>{const rad=Math.min(.085,room/2-.005);if(rad<.06||c.clear<.12)return 0;const n=3+Math.floor(c.r()*5),sp=.022,pts:number[][]=[[0,0],[rad*.45,0],[rad*.46,.006]];for(let i=0;i<n;i++)pts.push([rad*.95,i*sp+.05],[rad,i*sp+.06],[rad*.98,i*sp+.064]);pts.push([rad*.9,(n-1)*sp+.06],[rad*.5,(n-1)*sp+.012],[0,(n-1)*sp+.01]);c.s.add2(lathe(pts,36),[x+rad,c.y,front(c,rad*2)],'pc:#f2efe6');return rad*2+.01;};
const gn:Group=(c,x,room)=>{if(room<.34||c.clear<.12||c.d<.27)return 0;const n=2+Math.floor(c.r()*Math.min(5,(c.clear-.08)/.022)),H=.065+(n-1)*.022;
 c.s.add2(taper(new T.BoxGeometry(.325,H,.265),.93),[x+.165,c.y+H/2,c.z],'pm:#cdd1d4');for(let i=0;i<n;i++)c.s.add2(new T.BoxGeometry(.337,.005,.277),[x+.165,c.y+.065+i*.022-.003,c.z],'pm:#dde0e2');return .34;};
const pot:Group=(c,x,room)=>{const rad=Math.min(.15,room/2-.02,c.d/2-.02);if(rad<.1||c.clear<rad*1.8+.04)return 0;const h=rad*1.7;
 c.s.add2(lathe([[0,0],[rad-.006,0],[rad,.008],[rad,h-.006],[rad+.006,h],[rad-.004,h],[rad-.006,.012],[0,.012]],40),[x+rad+.02,c.y,c.z],'pm:#c9cdd0');
 for(const s of [-1,1])c.s.add2(new T.BoxGeometry(.045,.018,.03),[x+rad+.02+s*(rad+.02),c.y+h-.04,c.z],'pm:#b8bdc0');
 c.s.add2(lathe([[0,.03],[.02,.03],[.02,.012],[rad*.5,.01],[rad+.004,0],[rad+.004,-.004],[0,0]],36),[x+rad+.02,c.y+h,c.z],'pm:#d3d7da');return rad*2+.06;};
const boards:Group=(c,x,room)=>{if(c.clear<.3||room<.12)return 0;const n=2+Math.floor(c.r()*2),cols=['pp:#f2f0ea','pp:#3c7a4f','pp:#b3261e','pp:#2f6db5','pp:#e0b52a'];
 for(let k=0;k<n;k++)c.s.add2(new RoundedBoxGeometry(.3,.4,.014,2,.012),[x+.03+k*.03,c.y+.2,c.z-c.d/2+.06+k*.02],cols[(k+Math.floor(c.r()*5))%5],[-.12,Math.PI/2,0]);return .12+n*.03;};
function tub(s:Sink,x:number,y:number,z:number,w:number,h:number,d:number,lid:string,lab:number){
 const p=R('tubplain'),f=lab>=0?R('tub'+lab):p;s.add2(taper(printedBox(w,h,d,[p,p,p,p,f,p],.008),.94),[x,y+h/2,z],'pr:plastic');
 s.add2(new RoundedBoxGeometry(w+.008,.018,d+.008,2,.006),[x,y+h+.008,z],lid);}
const tubs:Group=(c,x,room)=>{const w=Math.min(.3,room-.01),d=Math.min(.22,c.d-.04),h=Math.min(.17,c.clear-.05);if(w<.18||h<.1)return 0;const lid=pick(c.r,['pp:#c0392b','pp:#2f6db5','pp:#3a8a4e','pp:#e0b030']);
 tub(c.s,x+w/2,c.y,front(c,d),w,h,d,lid,Math.floor(c.r()*3));if(c.clear>h*2+.08&&c.r()<.55)tub(c.s,x+w/2,c.y+h+.017,front(c,d),w,h,d,lid,c.r()<.5?Math.floor(c.r()*3):-1);return w;};
function carton(s:Sink,x:number,y:number,z:number,w:number,h:number,d:number,i:number,ry=0){const f=R('box'+i),sd=R('boxs'+i),tp=R('boxtop');s.add2(printedBox(w,h,d,[sd,sd,tp,tp,f,f],.004),[x,y+h/2,z],'pr:card',[0,ry,0]);}
const cartons=(set:number[]):Group=>(c,x,room)=>{const i=pick(c.r,set),w=Math.min(room-.01,[.38,.3,.3,.45,.4,.34,.4,.3][i]),h=Math.min(c.clear-.03,[.22,.25,.25,.33,.28,.32,.26,.28][i]),d=Math.min(c.d-.03,[.26,.23,.23,.3,.3,.28,.3,.25][i]);
 if(w<.22||h<.14||d<.16)return 0;carton(c.s,x+w/2,c.y,front(c,d),w,h,d,i,(c.r()-.5)*.05);if(c.clear>h*2+.04&&c.r()<.45)carton(c.s,x+w/2+(c.r()-.5)*.02,c.y+h,front(c,d),w,h,d,i,(c.r()-.5)*.08);return w;};
const sack:Group=(c,x,room)=>{if(room<.5||c.clear<.16||c.d<.32)return 0;const i=Math.floor(c.r()*2),h=.15,pl=R('sackplain');
 const lay=(y:number,ry:number)=>c.s.add2(printedBox(.5,h,.34,[pl,pl,R('sack'+i,true),pl,pl,pl],.06),[x+.25,y+h/2,c.z],'pr:card',[0,ry,0]);lay(c.y,(c.r()-.5)*.06);if(c.clear>.36&&c.r()<.6)lay(c.y+h-.01,(c.r()-.5)*.12);return .52;};
const water:Group=(c,x,room)=>{if(room<.37||c.clear<.22||c.d<.25)return 0;const p=R('pack');c.s.add2(printedBox(.36,.205,.24,[p,p,R('packtop'),p,p,p],.012),[x+.18,c.y+.1025,front(c,.24)],'pr:gloss');if(c.clear>.44&&c.r()<.6)c.s.add2(printedBox(.36,.205,.24,[p,p,R('packtop'),p,p,p],.012),[x+.18,c.y+.307,front(c,.24)],'pr:gloss');return .37;};
const crate:Group=(c,x,room)=>{if(room<.41||c.clear<.3||c.d<.3)return 0;const s=R('crate');c.s.add2(printedBox(.4,.28,.3,[s,s,R('cratetop'),s,s,s],.01),[x+.2,c.y+.14,front(c,.3)],'pr:plastic');return .41;};
const rolls:Group=(c,x,room)=>{if(room<.34||c.clear<.24)return 0;const layers=c.clear>.36?2:1;for(let l=0;l<layers;l++)for(let i=0;i<3;i++)for(let j=0;j<2;j++){const px=x+.06+i*.11,pz=c.z+(j-.5)*.11,py=c.y+l*.105;c.s.add2(cyl(.054,.054,.1,24),[px,py+.05,pz],'pw:#f6f5f0');c.s.add2(cyl(.021,.021,.101,16),[px,py+.05,pz],'pp:#c9b48c');}return .34;};
const jugs:Group=(c,x,room)=>{if(room<.2||c.clear<.3)return 0;const n=Math.min(Math.floor(room/.17),2);for(let k=0;k<n;k++){const i=Math.floor(c.r()*2),px=x+.085+k*.17,pz=front(c,.11),col=i?'pp:#2f6db5':'pp:#2f8a4a';
 c.s.add2(new RoundedBoxGeometry(.15,.25,.1,2,.02),[px,c.y+.125,pz],col);c.s.add2(cyl(.018,.018,.025,16),[px+.04,c.y+.262,pz],'pp:#f2f0ea');c.s.add2(new T.BoxGeometry(.03,.06,.05),[px-.045,c.y+.235,pz],col);
 const lab=new T.PlaneGeometry(.11,.13);remap(lab,R('jug'+i));c.s.add2(lab,[px,c.y+.12,pz+.0505],'pr:paper');}return n*.17;};
const binders:Group=(c,x,room)=>{const h=Math.min(.31,c.clear-.02);if(h<.22||room<.15)return 0;const n=Math.min(Math.floor(room/.075),3+Math.floor(c.r()*6)),dp=Math.min(.28,c.d-.03),k0=Math.floor(c.r()*6);
 for(let k=0;k<n;k++){const i=(k0+(c.r()<.7?0:k))%6,sd=R('bindside'+i);c.s.add2(printedBox(.07,h,dp,[sd,sd,sd,sd,R('bind'+i),sd],.004),[x+.036+k*.074,c.y+h/2,front(c,dp)],'pr:plastic');}return n*.074;};
const archive:Group=(c,x,room)=>{if(room<.34||c.clear<.27)return 0;const i=Math.floor(c.r()*2),s=R('archs'),dp=Math.min(.36,c.d-.02);c.s.add2(printedBox(.33,.25,dp,[s,s,R('kraft'),s,R('arch'+i),s],.003),[x+.165,c.y+.125,front(c,dp)],'pr:card');return .34;};
const reams:Group=(c,x,room)=>{if(room<.31||c.clear<.12||c.d<.22)return 0;const n=Math.min(Math.floor((c.clear-.03)/.052),2+Math.floor(c.r()*4)),rm=R('ream');for(let k=0;k<n;k++)c.s.add2(printedBox(.297,.05,.21,[rm,rm,R('tubplain'),rm,rm,rm],.002),[x+.15,c.y+.025+k*.051,front(c,.21)],'pr:paper',[0,(c.r()-.5)*.08,0]);return .31;};
const towels:Group=(c,x,room)=>{if(room<.34||c.clear<.14)return 0;const i=Math.floor(c.r()*4),n=Math.min(Math.floor((c.clear-.04)/.052),2+Math.floor(c.r()*4)),dp=Math.min(.26,c.d-.03);
 const f=R('tfold'+i),t=R('ttop'+i);
 for(let k=0;k<n;k++)c.s.add2(printedBox(.32,.05,dp,[f,f,t,t,f,f],.02),[x+.17+(c.r()-.5)*.012,c.y+.025+k*.05,front(c,dp)],'pr:terry',[0,(c.r()-.5)*.04,0]);
 return .34;};
/** Towel rolled up, spiral end towards +z. */
function rolledTowel(s:Sink,x:number,y:number,z:number,i:number,len=.24){const g0=new T.CylinderGeometry(.044,.044,len,24,1,false),g=g0.toNonIndexed();g0.dispose();
 const uv=g.getAttribute('uv') as T.BufferAttribute,side=R('terry'+i),end=R('roll'+i);
 for(const gr of g.groups){const r=gr.materialIndex===0?side:end;for(let v=gr.start;v<gr.start+gr.count;v++)uv.setXY(v,r[0]+uv.getX(v)*(r[2]-r[0]),r[1]+uv.getY(v)*(r[3]-r[1]));}
 g.clearGroups();g.rotateX(Math.PI/2);s.add2(g,[x,y+.044,z],'pr:terry');}
const rolled:Group=(c,x,room)=>{if(room<.34||c.clear<.2||c.d<.26)return 0;const i=Math.floor(c.r()*4),basket=c.r()<.6,w=.34,z=front(c,.26);let y=c.y;
 if(basket){const wv=R('weave');c.s.add2(printedBox(w,.12,.26,[wv,wv,R('weavein'),wv,wv,wv],.012),[x+w/2,c.y+.06,z],'pr:weave');y=c.y+.07;}
 for(let k=0;k<3;k++)rolledTowel(c.s,x+.075+k*.095,y,z,i);if(c.clear>.3)for(let k=0;k<2;k++)rolledTowel(c.s,x+.122+k*.095,y+.08,z,i);return w+.01;};
const oils:Group=(c,x,room)=>{if(c.clear<.2||room<.12)return 0;const n=Math.min(Math.floor(room/.07),3+Math.floor(c.r()*2));const i0=Math.floor(c.r()*9);for(let k=0;k<n;k++)spaBottle(c.s,x+.035+k*.07,c.y,front(c,.07)-(k%2)*.03,i0+k,(c.r()-.5)*.5);return n*.07;};
const candles:Group=(c,x,room)=>{if(c.clear<.2||room<.24)return 0;c.s.add2(cyl(.12,.12,.012,32),[x+.12,c.y+.006,c.z],'pm:#a8823f');for(let k=0;k<3;k++){const h=.1+k*.04,r=.038+(k%2)*.01,px=x+.06+k*.065;c.s.add2(lathe([[0,0],[r,0],[r,h-.004],[r*.96,h],[r*.82,h-.006],[0,h-.009]],32),[px,c.y+.012,c.z+(k%2)*.03],'pw:#efe6d1');c.s.add2(cyl(.0012,.0012,.014,6),[px,c.y+.012+h-.003,c.z+(k%2)*.03],'pp:#1b1b1b');}return .25;};
const singing:Group=(c,x,room)=>{if(room<.25||c.clear<.16)return 0;const rad=.075+c.r()*.035,h=rad*.75;c.s.add2(new RoundedBoxGeometry(rad*2.3,.04,rad*2.3,2,.016),[x+rad*1.15,c.y+.02,c.z],'pp:#5b1d18');
 c.s.add2(lathe([[0,0],[rad*.5,0],[rad*.82,h*.32],[rad,h*.82],[rad*.98,h],[rad*.93,h*.97],[rad*.78,h*.38],[rad*.42,h*.1],[0,h*.08]],40),[x+rad*1.15,c.y+.04,c.z],'pm:#a8823f');
 c.s.add2(cyl(.011,.011,.2,12),[x+rad*1.15,c.y+.052,c.z+rad*1.2],'pw:#6b4a2a',[0,0,Math.PI/2]);return rad*2.3+.02;};
const blanket:Group=(c,x,room)=>{if(room<.38||c.clear<.16)return 0;const n=Math.min(3,Math.floor((c.clear-.03)/.075)),dp=Math.min(.28,c.d-.03),i0=Math.floor(c.r()*4);
 for(let k=0;k<n;k++){const i=(k+i0)%4,f=R('bfold'+i),t=R('btop'+i);c.s.add2(printedBox(.36,.072,dp,[f,f,t,t,f,f],.03),[x+.18,c.y+.036+k*.072,front(c,dp)],'pr:cloth',[0,(c.r()-.5)*.05,0]);}return .38;};
const bags:Group=(c,x,room)=>{if(c.clear<.24||room<.14)return 0;const n=Math.min(Math.floor(room/.14),2);for(let k=0;k<n;k++){const i=Math.floor(c.r()*3),kr=R('kraft'),f=R('bag'+i);c.s.add2(printedBox(.12,.2,.07,[kr,kr,kr,kr,f,f],.012),[x+.07+k*.14,c.y+.1,front(c,.07)],i===2?'pr:gloss':'pr:paper',[0,(c.r()-.5)*.2,0]);}return n*.14;};
const sauces=sauce,syrups=syrup;
const loose:Group=(c,x,room)=>{if(c.clear<.24||room<.14)return 0;const n=Math.min(Math.floor(room/.07),3+Math.floor(c.r()*3)),i=Math.floor(c.r()*2);for(let k=0;k<n;k++)waterBottle(c.s,x+.035+k*.07,c.y,front(c,.065)-(k%2)*.07,i,(c.r()-.5)*.6);return n*.07;};

export type ShelfKind='books'|'coffee'|'bar'|'homekitchen'|'kitchen'|'drinks'|'supplies'|'office'|'spa'|'sound'|'dry'|'utensil';
const RECIPES:Record<ShelfKind,[number,Group][]>={
 books:[[6,books],[1.3,stack]],
 coffee:[[2,cups],[1.6,jars],[1.4,syrups],[1,tins],[1.2,bags],[1,glassesG]],
 bar:[[3,liquorG],[2,syrups],[1.2,wine],[1,glassesG]],
 homekitchen:[[1.5,jars],[1.2,sauces],[1,books],[1,plates],[1,bowls],[1.2,wine],[.8,spice],[.6,tins]],
 kitchen:[[2,tubs],[1.5,sauces],[1.2,spice],[1,plates],[1,bowls],[.8,boards],[1,jars],[.7,cans]],
 drinks:[[2.2,water],[2,crate],[2,cartons([0,1,2])],[.8,wine],[.8,loose]],
 supplies:[[2.6,cartons([3,4,7,5])],[1.6,rolls],[1.2,jugs],[1,towels]],
 office:[[3,binders],[2,archive],[1.2,reams],[.8,books]],
 spa:[[2,rolled],[2,towels],[1.5,oils],[1,candles]],
 sound:[[2.2,singing],[1.2,candles],[1.4,blanket],[1,rolled],[.8,oils]],
 dry:[[2,sack],[2.2,cartons([1,5,6,2])],[1.6,tubs],[1.2,jars],[1,cans],[1,sauces],[.6,spice]],
 utensil:[[2.4,gn],[2,plates],[1.6,bowls],[1,pot],[.8,tubs]],
};
/** Fills one shelf board between x0 and x1 (top at y, centred on z, depth d, free height clear). */
export function dressShelf(s:Sink,kind:ShelfKind,x0:number,x1:number,y:number,z:number,d:number,clear:number,seed:number){
 const r=rng(seed*7919+13),c:Shelf={s,y,z,d,clear,r},list=RECIPES[kind],total=list.reduce((a,q)=>a+q[0],0);
 let x=x0+.008+r()*.04,fails=0;
 while(x<x1-.06&&fails<8){
  if(r()<.1){x+=.08+r()*.16;continue;}
  let p=r()*total,g=list[0][1];for(const [w,f] of list){if((p-=w)<=0){g=f;break;}}
  const used=g(c,x,x1-x);if(used<=0){fails++;continue;}fails=0;x+=used+.02+r()*.05;
 }
}
/** Soft wash of LED light on a back panel: brightest just under the shelf (yTop), fading out over h. Faces +z. */
export function glowStrip(s:Sink,x:number,yTop:number,z:number,w:number,h:number){s.add2(remap(new T.PlaneGeometry(w,h),R('glow')),[x,yTop-h/2,z],'pr:glow');}
/** Only books, edge to edge (library and TV-wall shelves). */
export function bookRun(s:Sink,x0:number,x1:number,y:number,z:number,d:number,clear:number,seed:number){
 const r=rng(seed*104729+7),c:Shelf={s,y,z,d,clear,r};let x=x0;while(x<x1-.05){const u=books(c,x,x1-x);if(u<=0)break;x+=u+.004+r()*.01;}
}
/** A few books lying flat with a brass sphere on top (decor shelves). */
export function bookPile(s:Sink,x:number,y:number,z:number,d:number,clear:number,seed:number){stack({s,y,z,d,clear,r:rng(seed+3)},x-.14,.4);}

/** Hotel minibar top: kettle, cups on a tray, small bottles, glasses, wine. */
export function minibarTop(s:Sink,w:number,y:number,d:number,seed:number){
 const r=rng(seed),back=-d/2+.13,fr=d/2-.1;
 // Tray with the kettle and two cups at the left, small bottles in the middle, glasses and a wine at the right.
 s.add2(new RoundedBoxGeometry(.36,.016,.24,2,.006),[-w/2+.23,y+.008,back+.04],'pp:#2a1f17');
 s.add2(lathe([[0,0],[.075,0],[.078,.01],[.072,.17],[.05,.2],[.0,.2]],32),[-w/2+.12,y+.016,back],'pp:#ebe7df');s.add2(cyl(.035,.035,.012,24),[-w/2+.12,y+.222,back],'pp:#1b1b1b');
 s.add2(new T.BoxGeometry(.02,.14,.03),[-w/2+.035,y+.12,back],'pp:#1b1b1b');s.add2(cyl(.012,.02,.07,12),[-w/2+.2,y+.15,back],'pp:#ebe7df',[0,0,-.9]);
 cup(s,-w/2+.27,y+.016,back-.02);cup(s,-w/2+.3,y+.016,back+.1);
 for(let k=0;k<4;k++)miniBottle(s,-.07+k*.045,y,fr,Math.floor(r()*6)+k,(r()-.5)*.4);
 for(let k=0;k<2;k++)s.add2(lathe([[0,.1],[.034,.1],[.036,.004],[.032,0],[.03,.004],[.03,.094],[0,.094]],28),[w/2-.24+k*.08,y,fr-.02],'pg:#ffffff');
 wineBottle(s,w/2-.07,y,back+.02,Math.floor(r()*10),.3);
}
/** Signed distance from (x,y) to a closed outline: positive inside. */
function outlineDist(pts:number[][],x:number,y:number){
 let d=1e9,inside=false;
 for(let i=0,j=pts.length-1;i<pts.length;j=i++){const [ax,ay]=pts[j],[bx,by]=pts[i],ex=bx-ax,ey=by-ay,t=Math.max(0,Math.min(1,((x-ax)*ex+(y-ay)*ey)/(ex*ex+ey*ey||1)));
  d=Math.min(d,Math.hypot(x-ax-ex*t,y-ay-ey*t));if((ay>y)!==(by>y)&&x<ax+(y-ay)*ex/ey)inside=!inside;}
 return inside?d:-d;
}
/** A hanging garment cut from `pts`: a front skin printed `face` and a back skin printed `back`, alpha-cut to the
 * outline and meeting along it, so there are no hard sides. `thick` through the middle, rounding off over the last
 * 5 cm; soft vertical drape folds that start below the shoulders and deepen toward the hem. */
function garment(s:Sink,pts:number[][],face:Rect,back:Rect,x:number,y:number,z:number,ry:number,thick:number,r:Rnd){
 const NX=20,NY=30,X0=-.3,dx=.6/NX,dy=.92/NY,amp=.008+r()*.006,l0=.15+r()*.04,l1=.085+r()*.02,p0=r()*6.3,p1=r()*6.3,p2=r()*6.3;
 const P:number[]=[],U:number[]=[],I:number[]=[],sd:number[]=[];
 for(const side of [1,-1]){const base=P.length/3,uv=side>0?face:back;
  for(let j=0;j<=NY;j++)for(let i=0;i<=NX;i++){const px=X0+i*dx,py=-j*dy;
   if(side>0)sd.push(outlineDist(pts,px,py));const dd=sd[j*(NX+1)+i];
   const hang=T.MathUtils.smoothstep(-py,.1,.7),
    fold=hang*(amp*(Math.sin(px/l0*6.283+p0)*.65+Math.sin(px/l1*6.283+p1)*.35)+.004*Math.sin(py*9+p2)),
    t=thick/2*Math.sqrt(T.MathUtils.clamp(dd/.05,0,1));
   P.push(px,py,fold+side*t);U.push(uv[0]+(px-X0)/.6*(uv[2]-uv[0]),uv[1]+(1+py/.92)*(uv[3]-uv[1]));}
  for(let j=0;j<NY;j++)for(let i=0;i<NX;i++){const a=j*(NX+1)+i,b=a+1,c=a+NX+1,d=c+1;
   if(Math.max(sd[a],sd[b],sd[c],sd[d])<-.012)continue;
   if(side>0)I.push(base+a,base+c,base+b,base+b,base+c,base+d);else I.push(base+a,base+b,base+c,base+b,base+d,base+c);}}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('uv',new T.Float32BufferAttribute(U,2));g.setIndex(I);g.computeVertexNormals();
 s.add2(g,[x,y,z],'pr:garment',[0,ry,0]);
}
/** Staff uniform rail: posts, rail, wooden hangers with chef jackets and bib aprons (neck loop over the hanger)
 * hanging side-on, pressed close as on a real rail. */
export function uniformRail(s:Sink,w:number,h:number,d:number,seed:number){
 const r=rng(seed);for(const x of [-w/2+.03,w/2-.03]){s.add2(cyl(.015,.015,h,16),[x,h/2,0],'pm:#c9cdd0');s.add2(new T.BoxGeometry(.04,.02,d),[x,.01,0],'pm:#c9cdd0');}
 s.add2(cyl(.013,.013,w-.06,16),[0,h-.08,0],'pm:#d5d8da',[0,0,Math.PI/2]);
 const n=Math.floor((w-.2)/.07),jf=R('jacket'),jb=R('jacketb');
 for(let k=0;k<n;k++){const x=-w/2+.13+k*.07+(r()-.5)*.012,chef=r()<.62,ry=Math.PI/2+(r()-.5)*.12,ai=Math.floor(r()*3),yh=h-.105,cs=Math.cos(ry),sn=Math.sin(ry);
  s.add2(new T.TorusGeometry(.012,.0025,6,12,Math.PI),[x,h-.075,0],'pm:#b8bdc0',[0,ry,0]);s.add2(cyl(.0025,.0025,.02,6),[x,h-.096,0],'pm:#b8bdc0');
  for(const a of [-1,1])s.add2(new T.BoxGeometry(.2,.016,.012),[x+a*.1*cs,yh-.02,-a*.1*sn],'pw:#6b4a2a',[0,ry,-a*.2]);
  if(chef){garment(s,JACKET,jf,jb,x,yh,0,ry,.034,r);continue;}
  const ap=R('apron'+ai);garment(s,APRON,ap,ap,x,yh-.01,0,ry,.008,r);
  // Neck loop: two webbing straps from the bib corners up over the hanger.
  for(const a of [-1,1]){const ax=a*.105,ay=-.03,bx=a*.03,by=.012,mx=(ax+bx)/2,L=Math.hypot(bx-ax,by-ay);
   s.add2(new T.BoxGeometry(.016,L,.003),[x+mx*cs,yh-.01+(ay+by)/2,-mx*sn],'pw:'+APR_COL[ai],[0,ry,Math.atan2(ax-bx,by-ay)]);}}
}
