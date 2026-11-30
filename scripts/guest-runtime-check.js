(async()=>{
 const k=window.__kitchen,w=k.shift.getWorld();
 const roots=[];k.scene.traverse(o=>{if(o.name.startsWith('guest:'))roots.push(o)});
 let invalid=0,skinned=0,triangles=0;for(const root of roots)root.traverse(o=>{if(o.isSkinnedMesh){skinned++;triangles+=(o.geometry.index?.count||o.geometry.attributes.position.count)/3;o.skeleton.update();if(!Array.from(o.skeleton.boneMatrices).every(Number.isFinite))invalid++;}});
 const start=performance.now();let last=start,frames=0,max=0;await new Promise(resolve=>{function frame(t){frames++;max=Math.max(max,t-last);last=t;if(t-start>=5000)resolve();else requestAnimationFrame(frame);}requestAnimationFrame(frame);});
 return {guests:roots.length,seated:w.agents.filter(a=>a.kind==='guest'&&!a.gone&&a.seated).length,skinned,invalid,triangles,fps:frames*1000/(last-start),maxFrameMs:max,drawCalls:k.renderer.info.render.calls};
})()
