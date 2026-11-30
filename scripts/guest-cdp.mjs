// Isolated local browser QA; requires Chrome debugging port 9223.
import {readFile} from 'node:fs/promises';
const pages=await(await fetch('http://localhost:9223/json/list')).json();
const ws=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);
await new Promise(r=>ws.onopen=r);
let seq=0;const pending=new Map();
ws.onmessage=e=>{const m=JSON.parse(e.data);pending.get(m.id)?.(m);pending.delete(m.id);};
const call=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq,t=setTimeout(()=>reject(Error(method+' timed out')),20000);pending.set(id,m=>{clearTimeout(t);m.error?reject(m.error):resolve(m.result);});ws.send(JSON.stringify({id,method,params}));});
try{
 await call('Page.bringToFront');
 await call('Emulation.setFocusEmulationEnabled',{enabled:true});
 if(process.argv[2]==='navigate')console.log(await call('Page.navigate',{url:process.argv[3]||'http://localhost:5173'}));
 else if(process.argv[2]==='screenshot')console.log(JSON.stringify(await call('Page.captureScreenshot',{format:'jpeg',quality:75})));
 else {
 const expression=await readFile(process.argv[2],'utf8');
 console.log(JSON.stringify(await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true})));
 }
}finally{ws.close();}
