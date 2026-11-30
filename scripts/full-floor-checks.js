import {findPath,isWalkable,segmentWalkable,navigationInfo,approachCandidates} from '/src/game/navigation.ts';
import {plan,zones,SPACE_MODE} from '/src/data/layout.ts';
// Chef start aisle differs per space mode (drawing 4.46 m, widened 5.1 m).
const AISLE=SPACE_MODE==='drawing'?4.46:5.1;
export function audit(){
 const start=[9.07,AISLE];const paths=zones.map(z=>{const t=performance.now();const path=findPath(start,[...z.point]);let p=start,safe=true;for(const q of path){safe&&=segmentWalkable(p,q);p=q;}return {id:z.id,point:z.point,walkable:isWalkable(...z.point),reachable:!!path.length,waypoints:path.length,safe,ms:Math.round((performance.now()-t)*10)/10};});
 const tables=plan.items.filter(i=>i.catalogKey==='dining_table_2').map(i=>({id:i.id,reachable:approachCandidates(i).some(p=>findPath(start,p).length)}));
 return {navigationInfo,paths,tables,total:plan.items.length};
}
