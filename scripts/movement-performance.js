// Paste/run this async function in the browser after the scene finishes loading.
// Resets runtime chef positions to the test route. Does not modify floor data.
import {SPACE_MODE as SPACE_MODE_} from '/src/data/layout.ts';
// Chef aisle differs per space mode (drawing 4.46 m, widened 5.1 m).
const AISLE=SPACE_MODE_==='drawing'?4.46:5.1;
export const benchmarkMovement = async()=>{
 const g=__kitchen.game,results=[];
 const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 for(const mode of ['third','first','isometric','top']){
  g.getState().cancel();g.setState({selected:null,camera:mode,quality:'low',activeChef:'chef-01',chefs:g.getState().chefs.map((c,i)=>({...c,position:i?[10.42,AISLE]:[9.07,AISLE],path:[],seatedAt:undefined}))});
  await wait(1000);
  const accepted=g.getState().moveTo([9.07,1.7]),frames=[];let prev=performance.now(),start=prev;
  await new Promise(resolve=>{function frame(t){frames.push(t-prev);prev=t;if(g.getState().chefs[0].path.length&&t-start<12000)requestAnimationFrame(frame);else resolve()}requestAnimationFrame(frame)});
  const elapsed=prev-start;frames.sort((a,b)=>a-b);
  results.push({mode,accepted,arrived:g.getState().chefs[0].path.length===0,position:g.getState().chefs[0].position,fps:frames.length*1000/elapsed,p95:frames[Math.floor(frames.length*.95)],max:frames.at(-1),over50:frames.filter(t=>t>50).length,geometries:__kitchen.renderer.info.memory.geometries});
 }
 return results;
};
