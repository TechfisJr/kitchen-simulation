from pathlib import Path
p=Path('src/interaction/config.ts');s=p.read_text().replace("const count=w>.65?Math.max(2,Math.floor(w/.42)):1", "const count=cook?1:w>1.1?Math.max(2,Math.floor(w/.6)):1");p.write_text(s)
p=Path('src/interaction/engine.ts');s=p.read_text().replace("on('sim_pan','k_pass','surface-4'", "on('sim_pan','k_pass','surface-3'").replace("on('sim_plate','k_pass','surface-6'", "on('sim_plate','k_pass','surface-4'");s=s.replace("function navTarget(j:Job){return ['wash'].includes(spec(j.action)?.processor||'')?j.target:j.target;}",'''function contactPoint(j:Job):Vec3 {
 const kind=spec(j.action)?.processor;if(['place','insert','transfer'].includes(kind||'')){const item=j.secondary||held(j.actor)[0],slot=item?fit(item,j.target,kind==='place'?'surface':'storage',typeof j.params?.slot==='string'?j.params.slot:undefined).slot:null;if(slot){const t=transform(j.target),[x,y,z]=slot.position;return [t.position[0]+x*Math.cos(t.yaw)+z*Math.sin(t.yaw),t.position[1]+y,t.position[2]-x*Math.sin(t.yaw)+z*Math.cos(t.yaw)];}}
 return profile(j.target)?.capabilities.includes('portable')?transform(j.target).position:anchorWorld(j.target,spec(j.action)?.anchor||'contact')||transform(j.target).position;
}
export function interactionPoint(j:Job){return contactPoint(j);}
function jobCandidates(j:Job){const root=rootTarget(j.target),o=resolveObject(root)!,t=transform(root),point=contactPoint(j);let list=candidates(j.target,spec(j.action)?.processor==='open');
 if(profile(root)?.capabilities.includes('surface')){const dx=point[0]-t.position[0],dz=point[2]-t.position[2],lx=dx*Math.cos(t.yaw)-dz*Math.sin(t.yaw),lz=dx*Math.sin(t.yaw)+dz*Math.cos(t.yaw),w=Number(o.properties.width),d=Number(o.properties.depth);
 for(const [x,z]of [[lx,d/2+.36],[lx,-d/2-.36],[w/2+.36,lz],[-w/2-.36,lz]])list.push([t.position[0]+x*Math.cos(t.yaw)+z*Math.sin(t.yaw),t.position[2]-x*Math.sin(t.yaw)+z*Math.cos(t.yaw)]);
 }
 return list.filter(p=>isWalkable(...p)&&(spec(j.action)?.processor==='move'||Math.hypot(p[0]-point[0],p[1]-point[2])<1.04));
}''');s=s.replace("const points=candidates(navTarget(j),a.processor==='open').sort", "const points=jobCandidates(j).sort");s=s.replace("const point=anchorWorld(j.target,spec(j.action)!.anchor)||transform(j.target).position;", "const point=contactPoint(j);");p.write_text(s)
p=Path('src/world/Chef.tsx');s=p.read_text().replace('transform,anchorWorld,spec','transform,interactionPoint,spec').replace("anchorWorld(job!.target,spec(job!.action)?.anchor||'contact')",'interactionPoint(job!)');p.write_text(s)
