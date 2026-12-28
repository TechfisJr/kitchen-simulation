// Minimal Chrome DevTools Protocol client (Node 22+: global WebSocket and fetch).
export async function connect(port=9231){
 const pages=await(await fetch(`http://127.0.0.1:${port}/json/list`)).json();
 let page=pages.find(p=>p.type==='page');
 if(!page)page=await(await fetch(`http://127.0.0.1:${port}/json/new?about:blank`,{method:'PUT'})).json();
 const ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
 let seq=0;const pending=new Map(),errors=[];const listeners=new Map();
 ws.onmessage=e=>{const m=JSON.parse(e.data);
  if(m.method==='Runtime.exceptionThrown')errors.push((m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text||'').slice(0,500));
  if(m.method&&listeners.has(m.method))for(const f of listeners.get(m.method))f(m.params);
  if(m.id&&pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id);}};
 const call=(method,params={},timeout=120000)=>new Promise((res,rej)=>{const id=++seq;const t=setTimeout(()=>{pending.delete(id);rej(new Error('CDP timeout '+method));},timeout);
  pending.set(id,m=>{clearTimeout(t);m.error?rej(new Error(method+': '+m.error.message)):res(m.result||{});});ws.send(JSON.stringify({id,method,params}));});
 const once=method=>new Promise(r=>{const f=p=>{listeners.get(method).delete(f);r(p);};if(!listeners.has(method))listeners.set(method,new Set());listeners.get(method).add(f);});
 const ev=async(expression)=>{const r=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw new Error('eval: '+(r.exceptionDetails.exception?.description||r.exceptionDetails.text));return r.result?.value;};
 await call('Runtime.enable');await call('Page.enable');
 const size=async(width,height)=>call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
 const go=async(url)=>{const loaded=once('Page.loadEventFired');await call('Page.navigate',{url});await loaded;};
 const shot=async(quality=92)=>Buffer.from((await call('Page.captureScreenshot',{format:'jpeg',quality,optimizeForSpeed:false})).data,'base64');
 return {call,ev,go,shot,size,errors,close:()=>ws.close()};
}
export const wait=ms=>new Promise(r=>setTimeout(r,ms));
