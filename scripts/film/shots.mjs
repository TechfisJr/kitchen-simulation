// SOLAVITA — whole-building film: shot list and camera/storey choreography.
// World frame: every storey shares the plan frame (x 0..22 m, z 0..18.6 m); y = 0 on the floor in a floor page,
// y = elevation of the storey in the building page. One continuous helix climbs the tower floor by floor.
export const FPS=30;
export const C=[10.8,9.3];
/** Building storeys, bottom to top (data/building.ts FLOORS). */
export const STOREYS=['b1','f1','f2','f3','f4','f5','f6','f7','f8','f9','f10','f11','f12','roof'];
/** Elevation of each storey above floor 1 (m); read again from the building page at record time. */
export const ELEV={b1:-3.6,f1:0,f2:3.6,f3:7.2,f4:10.8,f5:14.4,f6:18,f7:21.6,f8:25.2,f9:28.8,f10:32.4,f11:36,f12:39.6,roof:43.2};

const D2R=Math.PI/180;
export const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
export const lerp=(a,b,t)=>a+(b-a)*t;
export const ease={
 io:t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2,
 sine:t=>-(Math.cos(Math.PI*t)-1)/2,
 out:t=>1-Math.pow(1-t,3),
 outExpo:t=>t>=1?1:1-Math.pow(2,-10*t),
 in:t=>t*t*t,
 outBack:t=>{const c1=1.35,c3=c1+1;return 1+c3*Math.pow(t-1,3)+c1*Math.pow(t-1,2);},
};
const L3=(a,b,t)=>[lerp(a[0],b[0],t),lerp(a[1],b[1],t),lerp(a[2],b[2],t)];

/* ---------- the tour: visited floors, labels, helix angles ---------- */
/** Interior glide: eye-level camera moving from→to while the look point drifts look0→look1. */
const I=(from,to,look0,look1,title,sec=2.4,fov=52)=>({from,to,look0,look1,title,sec,fov});
export const TOUR=[
 {id:'b1',  act:'II',title:'TẦNG HẦM B1 · NHẬN HÀNG & BẾP SƠ CHẾ',interiors:[
  I([13.6,1.5,5.1],[13.1,1.45,4.5],[10.9,.8,3.1],[11.4,.8,2.6],'TẦNG HẦM B1 · PHÒNG ĂN NHÂN VIÊN')]},
 {id:'f1',  act:'II',title:'TẦNG 1 · SẢNH CHÍNH & COFFEE',interiors:[
  I([12.95,1.6,9.4],[12.2,1.6,8.55],[8.9,1.3,4.3],[8.5,1.25,4.9],'TẦNG 1 · SẢNH ĐÓN & QUẦY LỄ TÂN'),
  I([12.4,1.5,16.0],[11.6,1.45,15.4],[9.0,1.1,12.4],[8.7,1.05,12.8],'TẦNG 1 · COFFEE & QUẦY BAR')]},
 {id:'f2',  act:'II',title:'TẦNG 2 · SPA · GYM · SOUND HEALING',interiors:[
  I([13.2,1.5,7.0],[12.6,1.45,7.6],[9.0,.9,10.0],[8.6,.9,10.4],'TẦNG 2 · SẢNH NGHỈ SPA'),
  I([12.8,1.5,4.3],[12.2,1.45,4.0],[7.6,.7,2.2],[8.0,.7,2.4],'TẦNG 2 · PHÒNG TRỊ LIỆU'),
  I([11.6,1.55,14.6],[10.8,1.5,14.4],[7.5,.8,14.4],[7.3,.8,14.0],'TẦNG 2 · PHÒNG GYM')]},
 {id:'f3',  act:'II',keepCrew:true,title:'TẦNG 3 · NHÀ HÀNG & BẾP MỞ',interiors:[
  I([16.4,1.6,10.85],[15.3,1.6,9.95],[9.5,1.3,5.0],[8.8,1.25,6.2],'TẦNG 3 · SẢNH ĂN CHÍNH · WARM INDOCHINE',2.7),
  I([13.4,1.5,15.8],[12.6,1.45,15.2],[9.6,1.0,12.4],[9.2,1.0,12.9],'TẦNG 3 · LOUNGE & BÀN TRÒN')]},
 {id:'f4',  act:'II',title:'TẦNG 4 · KHÁCH SẠN · 5 PHÒNG C D E G H',interiors:[
  I([20.5,1.6,9.4],[20.17,1.55,8.67],[18.5,.7,5.0],[18.3,.7,4.8],'TẦNG 4 · PHÒNG H · GÓC KÍNH CONG')]},
 {id:'f5',  act:'II',title:'TẦNG 5 · KHÁCH SẠN · 5 PHÒNG C D E G H',high:true,interiors:[
  I([9.8,1.55,12.5],[10.28,1.5,13.14],[12.6,.7,16.2],[12.8,.7,16.4],'TẦNG 5 · PHÒNG C · 52 M²')]},
 {id:'f6',  act:'II',title:'TẦNG 6 · KHÁCH SẠN · 5 PHÒNG C D E G H',interiors:[
  I([13.0,1.55,9.1],[12.68,1.5,8.37],[11.5,.7,5.7],[11.3,.7,5.4],'TẦNG 6 · PHÒNG G · 2 GIƯỜNG ĐƠN')]},
 {id:'f7',  act:'II',title:'TẦNG 7 · KHÁCH SẠN · 5 PHÒNG C D E G H',high:true,interiors:[
  I([3.8,1.55,17.7],[4.4,1.5,17.18],[6.8,.7,15.1],[7.0,.7,14.9],'TẦNG 7 · PHÒNG D · 42 M²')]},
 {id:'f8',  act:'II',title:'TẦNG 8 · KHÁCH SẠN · 5 PHÒNG C D E G H',interiors:[
  I([14.6,1.55,10.3],[12.4,1.55,10.3],[4.0,1.3,10.3],[3.8,1.3,10.25],'TẦNG 8 · HÀNH LANG KHÁCH SẠN')]},
 {id:'f9',  act:'II',title:'TẦNG 9 · KHÁCH SẠN · 4 PHÒNG A B C D',high:true,interiors:[
  I([20.5,1.6,3.9],[20.09,1.55,4.59],[18.3,.7,7.6],[18.1,.7,7.8],'TẦNG 9 · PHÒNG B · 68 M²')]},
 {id:'f10', act:'II',title:'TẦNG 10 · KHÁCH SẠN · 4 PHÒNG A B C D',interiors:[
  I([9.9,1.55,8.7],[9.31,1.5,8.16],[6.7,.7,5.8],[6.5,.7,5.6],'TẦNG 10 · PHÒNG A · 46 M²')]},
 {id:'f11', act:'II',title:'TẦNG 11 · PENTHOUSE & SÂN VƯỜN',interiors:[
  I([14.3,1.6,7.6],[13.3,1.6,6.75],[10.0,1.25,4.4],[9.6,1.25,5.2],'TẦNG 11 · PHÒNG KHÁCH PENTHOUSE'),
  I([18.7,1.6,11.4],[18.57,1.55,10.6],[17.6,.9,4.6],[17.4,.9,4.8],'TẦNG 11 · BẾP & BÀN ĂN PENTHOUSE')]},
 {id:'f12', act:'II',zoom:.86,title:'TẦNG 12 · PHÒNG HỌP & HỘI NGHỊ',interiors:[
  I([17.4,1.6,11.2],[17.4,1.55,10.3],[17.4,.8,4.0],[17.4,.8,4.2],'TẦNG 12 · PHÒNG HỌP 58 M²')]},
 {id:'roof',act:'II',zoom:.84,title:'SÂN THƯỢNG · VƯỜN MÁI & SÀN GỖ NÂNG',interiors:[
  I([13.5,1.7,11.0],[12.6,1.65,10.2],[8.6,.8,6.6],[8.4,.8,6.8],'SÂN THƯỢNG · SÀN GỖ NÂNG & CHÒI NGHỈ')]},
];
const THETA0=28,STEP=48;
export const AERIAL_SEC=3.3;
/** Floor page aerial: one fast full orbit around the floor, pushing in a little. u in [0,1]. y relative to the floor.
 *  Angle runs near-linear (keeps speed through the crossfades); alternate floors fly higher for variety. */
export function aerial(k,u){
 const f=TOUR[k],z=f.zoom||1,s=ease.sine(u),a=.45*u+.55*s,th=(THETA0+k*STEP+360*a)*D2R;
 const R=lerp(28,25.5,s)*z,H=(f.high?lerp(19,17,s):lerp(15.5,14,s))*z;
 return {p:[C[0]+R*Math.cos(th),H,C[1]+R*Math.sin(th)],t:[C[0],lerp(.2,.5,s),C[1]],fov:40};
}
const lift=(pose,dy)=>({p:[pose.p[0],pose.p[1]+dy,pose.p[2]],t:[pose.t[0],pose.t[1]+dy,pose.t[2]],fov:pose.fov});
/** Orbit pose around the tower axis. */
const orbit=(deg,R,H,ty,fov=34)=>({p:[C[0]+R*Math.cos(deg*D2R),H,C[1]+R*Math.sin(deg*D2R)],t:[C[0],ty,C[1]],fov});
/** Interpolate two poses through polar coordinates about the tower axis, so the camera swings around it. */
function swing(a,b,s,bump=0){
 const pol=q=>{const dx=q.p[0]-C[0],dz=q.p[2]-C[1];return {r:Math.hypot(dx,dz),th:Math.atan2(dz,dx),h:q.p[1]};};
 const A=pol(a),B=pol(b);let d=B.th-A.th;while(d>Math.PI)d-=2*Math.PI;while(d<-Math.PI)d+=2*Math.PI;
 const r=lerp(A.r,B.r,s)+bump*Math.sin(Math.PI*s),th=A.th+d*s,h=lerp(A.h,B.h,s)+bump*.55*Math.sin(Math.PI*s);
 return {p:[C[0]+r*Math.cos(th),h,C[1]+r*Math.sin(th)],t:L3(a.t,b.t,s),fov:lerp(a.fov,b.fov,s)};
}
const idx=id=>STOREYS.indexOf(id);
const S=(dy=0,v=true)=>({dy,v});

/* ---------- clips ---------- */
export function buildClips(E=ELEV){
 const clips=[];
 const add=c=>{c.frames=Math.round(c.sec*FPS);clips.push(c);return c;};
 const top=E.roof+3.2;
 // 1. Opening: the closed tower from the street, craning up. Title card over it.
 add({id:'open',page:'building',split:false,sec:4.2,xfade:0,label:null,title:'open',
  frame:u=>{const s=ease.io(u);return {pose:swing(orbit(212,32,1.4,15,40),orbit(246,90,24,23.5,34),s),storeys:STOREYS.map(()=>S())};}});
 // 2. Act I: storeys assemble bottom to top, then the stack opens into an exploded view.
 const G=3.0;
 add({id:'assembly',page:'building',split:true,sec:7.2,xfade:.35,cut:true,label:{act:'I',n:1,text:'KIẾN TRÚC TÒA NHÀ · 14 TẦNG LẮP GHÉP'},progress:'build',
  frame:u=>{const t=u*7.2;
   const st=STOREYS.map((id,i)=>{const t0=.25+i*.27,k=clamp((t-t0)/.62);if(k<=0)return S(0,false);
    const drop=(1-ease.out(k))*16,ex=ease.io(clamp((t-4.6)/1.8))*i*G;return S(drop+ex);});
   const grown=clamp((t-.25)/(13*.27+.62)),stackTop=lerp(E.b1+4,top,ease.sine(grown)),explode=ease.io(clamp((t-4.6)/1.8));
   const H=stackTop+explode*13*G;
   const pose=orbit(lerp(250,322,ease.sine(u)),lerp(34,98,ease.io(clamp(t/7))),lerp(10,H*.62+14,ease.sine(u)),lerp(4,H*.47,ease.sine(u)),34);
   return {pose,storeys:st,progress:Math.min(1,grown)};}});
 // 3. Dive: everything above B1 flies off, the camera drops onto the basement.
 const first=TOUR[0];
 add({id:'dive',page:'building',split:true,sec:1.9,xfade:0,cut:false,label:null,
  frame:u=>{const s=ease.io(u);
   const st=STOREYS.map((id,i)=>{if(i===0)return S(0);const k=clamp((u-.04*(13-i))/.55);return S(i*G*(1-ease.io(clamp(u/.7)))+ease.in(k)*70,k<1);});
   const from=orbit(322,98,(top+13*G)*.62+14,(top+13*G)*.47,34);
   return {pose:swing(from,lift(aerial(0,0),E[first.id]),s,8),storeys:st};}});
 // 4. Act II: the floors, one helix.
 TOUR.forEach((f,k)=>{
  if(k>0){const prev=TOUR[k-1],a=idx(prev.id),b=idx(f.id),n=b-a,sec=n>1?1.55+.12*n:1.05;
   add({id:'rise-'+f.id,page:'building',split:true,sec,xfade:.4,label:{act:'II',n:k+1,text:f.title},progress:'floor',floor:f.id,from:prev.id,
    frame:u=>{const s=ease.io(u);
     const st=STOREYS.map((id,i)=>{if(i<=a)return S(0);if(i>b)return S(0,false);const m=i-a-1,t0=.04+.5*m/Math.max(1,n),k2=clamp((u-t0)/.42);return S((1-ease.out(k2))*26);});
     return {pose:swing(lift(aerial(k-1,1),E[prev.id]),lift(aerial(k,0),E[f.id]),s,5+n*.6),storeys:st};}});}
  add({id:'aerial-'+f.id,page:f.id,kind:'aerial',sec:AERIAL_SEC,xfade:.45,label:{act:'II',n:k+1,text:f.title},progress:'floor',floor:f.id,
   frame:u=>({pose:aerial(k,u)})});
  (f.interiors||[]).forEach((it,j)=>{
   add({id:'inside-'+f.id+(j?'-'+(j+1):''),page:f.id,kind:'interior',sec:it.sec,xfade:.4,label:{act:'II',n:k+1,text:it.title},progress:'floor',floor:f.id,
    frame:u=>{const s=ease.sine(u);return {pose:{p:L3(it.from,it.to,s),t:L3(it.look0,it.look1,s),fov:it.fov}};}});});
 });
 // 5. Finale: pull out of the roof to the whole cut-away tower, then the walls close into the finished building.
 const last=TOUR.length-1;
 add({id:'pullout',page:'building',split:true,sec:3.0,xfade:.4,label:{act:'III',n:1,text:'SOLAVITA · TOÀN TÒA NHÀ · OM 11.14'},progress:'floor',floor:'roof',
  frame:u=>{const s=ease.io(u);return {pose:swing(lift(aerial(last,1),E.roof),orbit(118,90,27,23.5,34),s,6),storeys:STOREYS.map(()=>S())};}});
 add({id:'close',page:'building',split:false,sec:4.6,xfade:.9,label:null,title:'end',
  frame:u=>{const s=ease.sine(u);return {pose:swing(orbit(118,90,27,23.5,34),orbit(152,94,19,23.5,34),s),storeys:STOREYS.map(()=>S())};}});
 return clips;
}
