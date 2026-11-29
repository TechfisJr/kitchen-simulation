export async function camerasAndPerformance(){
 const game=window.__kitchen.game,initial=game.getState(),samples=[];
 const frames=n=>new Promise(resolve=>{let left=n;function step(){if(--left<=0)resolve();else requestAnimationFrame(step);}requestAnimationFrame(step);});
 const measure=async(ms=3000)=>{const d=[];let previous=performance.now(),start=previous;await new Promise(resolve=>{function step(t){d.push(t-previous);previous=t;if(t-start<ms)requestAnimationFrame(step);else resolve();}requestAnimationFrame(step);});d.shift();const average=d.reduce((a,b)=>a+b,0)/d.length;d.sort((a,b)=>a-b);return {frames:d.length,fps:+(1000/average).toFixed(1),medianMs:+d[Math.floor(d.length*.5)].toFixed(2),p95Ms:+d[Math.floor(d.length*.95)].toFixed(2)};};
 try{
  game.getState().overview();game.getState().setQuality('high');
  for(const mode of ['isometric','top','third','first']){
   game.getState().setCamera(mode);await frames(5);const camera=window.__kitchen.getCamera(),chef=game.getState().chefs.find(c=>c.id===game.getState().activeChef);
   const m=camera.matrixWorld.elements,direction=[-m[8],-m[9],-m[10]];
   if(mode==='top'&&(!camera.isOrthographicCamera||direction[1]>-.999))throw Error('Top camera is not orthographic north-up');
   if(mode==='first'&&(Math.abs(camera.position.x-chef.position[0])>.01||Math.abs(camera.position.z-chef.position[1])>.01))throw Error('First-person camera offset');
   const performance=await measure();samples.push({mode,quality:'high',...performance,camera:camera.position.toArray(),direction,calls:window.__kitchen.renderer.info.render.calls,triangles:window.__kitchen.renderer.info.render.triangles});
  }
  game.getState().setQuality('low');game.getState().setCamera('isometric');await frames(5);samples.push({mode:'isometric',quality:'low',...await measure()});
  const memoryBefore={...window.__kitchen.renderer.info.memory};
  for(let i=0;i<3;i++)for(const mode of ['top','first','third','isometric']){game.getState().setCamera(mode);await frames(3);}
  const memoryAfter={...window.__kitchen.renderer.info.memory};
  if(memoryAfter.geometries>memoryBefore.geometries+10||memoryAfter.textures>memoryBefore.textures+2)throw Error('Camera switch resource growth');
  const gl=window.__kitchen.renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');
  return {samples,memoryBefore,memoryAfter,viewport:[innerWidth,innerHeight],dpr:devicePixelRatio,renderer:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):null,heapMB:Math.round(performance.memory.usedJSHeapSize/1048576)};
 }finally{game.setState({...initial,revision:game.getState().revision+1});}
}
