import {create} from 'zustand';

/* =====================================================================
 * "Người · Bật / Tắt": shows or hides every person in the scene (guests,
 * staff, walkers, chefs). Remembered across visits; ?people=off|on in the
 * URL overrides it (handy for screenshots of empty rooms).
 * ===================================================================== */

const KEY='solavita.people';

function readInitial():boolean{
 try{
  const q=new URLSearchParams(location.search).get('people');
  if(q==='off'||q==='0')return false;
  if(q==='on'||q==='1')return true;
  return localStorage.getItem(KEY)!=='off';
 }catch{return true;}
}

export const usePeople=create<{on:boolean;setOn:(on:boolean)=>void;toggle:()=>void}>((set,get)=>({
 on:readInitial(),
 setOn:on=>{set({on});try{localStorage.setItem(KEY,on?'on':'off');}catch{/* storage unavailable */}},
 toggle:()=>get().setOn(!get().on),
}));
