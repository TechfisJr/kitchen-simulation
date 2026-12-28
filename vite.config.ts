import {defineConfig,loadEnv,type Connect,type Plugin} from 'vite';
import {createHmac,timingSafeEqual} from 'node:crypto';
import type {IncomingMessage,ServerResponse} from 'node:http';
import {passwordHash} from './src/auth/hash';

/* One entry password, SITE_PASSWORD in .env.local (SOLAVITA_PASSWORD works too), checked in two places:
 *  - the dev and preview servers: every request needs the session cookie, without it the browser gets the sign-in
 *    page and no file at all;
 *  - a build put on a static host, which has no such server: src/auth/Gate.tsx asks, knowing only a digest.
 * Signing in on the preview server also opens the gate inside the build, so nobody is asked twice. */
const COOKIE='solavita_session';
const MAX_AGE=60*60*24*30;
const OPEN=new Set(['/favicon.svg']);

const sessionToken=(password:string)=>createHmac('sha256',password).update('solavita-session-v1').digest('hex');
const sameText=(a:string,b:string)=>{const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y);};
const cookieOf=(req:IncomingMessage,name:string)=>(req.headers.cookie||'').split(';').map(s=>s.trim().split('=')).find(([k])=>k===name)?.[1];
const safeNext=(raw:string|null)=>raw&&raw.startsWith('/')&&!raw.startsWith('//')?raw:'/';

function readBody(req:IncomingMessage):Promise<string>{
 return new Promise((resolve,reject)=>{let data='';req.on('data',c=>{data+=c;if(data.length>4096){reject(new Error('body too large'));req.destroy();}});req.on('end',()=>resolve(data));req.on('error',reject);});
}

// Failed attempts per address: 8 tries, then a 5-minute pause.
const attempts=new Map<string,{n:number;until:number}>();
const locked=(ip:string)=>{const a=attempts.get(ip);return !!a&&a.until>Date.now();};
const fail=(ip:string)=>{const a=attempts.get(ip)||{n:0,until:0};a.n++;if(a.n>=8){a.until=Date.now()+5*60_000;a.n=0;}attempts.set(ip,a);};

const esc=(s:string)=>s.replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
function page(next:string,error=''){
 return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>SOLAVITA · Đăng nhập</title><link rel="icon" type="image/svg+xml" href="/favicon.svg">
<style>
*{box-sizing:border-box}html,body{height:100%;margin:0}
body{display:grid;place-items:center;padding:24px;color:#f3ecdf;font-family:'DM Sans',Manrope,system-ui,sans-serif;
 background:radial-gradient(120% 90% at 50% 38%,#1c2d2a 0%,#0f1a19 45%,#070c0c 100%);overflow:hidden}
body::before{content:'';position:fixed;width:760px;height:760px;left:50%;top:44%;transform:translate(-50%,-50%);border-radius:50%;
 background:radial-gradient(circle,rgba(224,166,74,.15),rgba(224,166,74,.04) 38%,transparent 66%);pointer-events:none}
form{position:relative;width:min(400px,100%);display:grid;justify-items:center;text-align:center;animation:rise .8s cubic-bezier(.2,.8,.2,1) both}
.brand{display:flex;align-items:center;gap:14px}
.brand span{font:800 28px Manrope,'DM Sans',sans-serif;letter-spacing:.42em;margin-right:-.42em}
.eyebrow{margin:14px 0 36px;font-size:11px;font-weight:600;letter-spacing:.36em;color:#d6b26e}
label{justify-self:stretch;text-align:left;font-size:12px;letter-spacing:.08em;color:#b9c4bb;margin-bottom:8px}
input{width:100%;padding:15px 16px;border-radius:12px;border:1px solid rgba(214,178,110,.35);background:rgba(8,14,14,.6);color:#f6ecd8;
 font:500 16px 'DM Sans',system-ui,sans-serif;letter-spacing:.08em;outline:none;transition:border-color .2s,box-shadow .2s}
input:focus{border-color:#e0a64a;box-shadow:0 0 0 4px rgba(224,166,74,.14)}
button{margin-top:16px;width:100%;padding:15px;border:0;border-radius:12px;cursor:pointer;font:700 14px 'DM Sans',system-ui,sans-serif;letter-spacing:.18em;
 color:#1b140b;background:linear-gradient(180deg,#ecc684,#d9a556);box-shadow:0 10px 30px rgba(224,166,74,.22);transition:transform .15s,box-shadow .2s}
button:hover{transform:translateY(-1px);box-shadow:0 14px 36px rgba(224,166,74,.3)}
.error{margin-top:14px;font-size:13px;color:#f1a88f}
.note{margin-top:30px;font-size:11px;letter-spacing:.1em;color:#7f8c85}
@keyframes rise{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
@media(prefers-reduced-motion:reduce){form{animation:none}}
</style></head><body>
<form method="post" action="/__auth">
 <div class="brand"><svg width="38" height="38" viewBox="0 0 34 34" aria-hidden="true"><path d="M5 25C5 13 13 6 29 5c0 13-7 21-19 21-2 0-3.5-.3-5-1Z" fill="#e0a64a"/><path d="M5 25c6-7 12-11 20-16" stroke="#173029" stroke-width="1.8" fill="none" stroke-linecap="round"/><path d="M3 29c2-2 4-3.5 6-4.5" stroke="#e0a64a" stroke-width="2" stroke-linecap="round"/></svg><span>SOLAVITA</span></div>
 <div class="eyebrow">KHÔNG GIAN NỘI BỘ · CẦN MẬT KHẨU</div>
 <label for="pw">Mật khẩu truy cập</label>
 <input id="pw" name="password" type="password" autocomplete="current-password" required autofocus>
 <input type="hidden" name="next" value="${esc(next)}">
 <button type="submit">VÀO KHÔNG GIAN</button>
 ${error?`<div class="error" role="alert">${esc(error)}</div>`:''}
 <div class="note">Liên kết này chỉ dành cho người được mời.</div>
</form></body></html>`;
}

function send(res:ServerResponse,status:number,html:string,headers:Record<string,string>={}){
 res.writeHead(status,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Robots-Tag':'noindex',...headers});res.end(html);
}

function passwordGate(password:string|undefined):Plugin{
 const gate=(secure:boolean,built:boolean):Connect.NextHandleFunction=>async(req,res,next)=>{
  if(!password)return next();
  const token=sessionToken(password),url=new URL(req.url||'/','http://local');
  if(OPEN.has(url.pathname))return next();
  const ip=req.socket.remoteAddress||'?';
  if(url.pathname==='/__auth'&&req.method==='POST'){
   let form:URLSearchParams;
   try{form=new URLSearchParams(await readBody(req));}catch{return send(res,413,page('/','Yêu cầu không hợp lệ.'));}
   const target=safeNext(form.get('next'));
   if(locked(ip))return send(res,429,page(target,'Thử sai quá nhiều lần. Vui lòng đợi 5 phút.'));
   if(!sameText(form.get('password')||'',password)){fail(ip);return send(res,401,page(target,'Mật khẩu không đúng.'));}
   attempts.delete(ip);
   const cookie={'Set-Cookie':`${COOKIE}=${token}; Path=/; Max-Age=${MAX_AGE}; HttpOnly; SameSite=Lax${secure?'; Secure':''}`};
   if(!built){res.writeHead(303,{Location:target,'Cache-Control':'no-store',...cookie});return res.end();}
   const js=(s:string)=>JSON.stringify(s).replace(/</g,'\\u003c');
   return send(res,200,`<!doctype html><meta charset="utf-8"><script>try{localStorage.setItem('solavita.gate',${js(passwordHash(password))})}catch(e){}location.replace(${js(target)})</script>`,cookie);
  }
  const have=cookieOf(req,COOKIE);
  if(have&&sameText(have,token))return next();
  if((req.headers.accept||'').includes('text/html'))return send(res,401,page(safeNext(url.pathname+url.search)));
  res.writeHead(401,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'});res.end('Unauthorized');
 };
 return {
  name:'solavita-password-gate',
  configureServer(server){
   if(!password)server.config.logger.warn('[password-gate] SITE_PASSWORD is not set: the site is open to anyone on the network.');
   server.middlewares.use(gate(!!server.config.server.https,false));
  },
  configurePreviewServer(server){
   if(!password)server.config.logger.warn('[password-gate] SITE_PASSWORD is not set: the site is open to anyone on the network.');
   server.middlewares.use(gate(!!server.config.preview.https,true));
  },
 };
}

export default defineConfig(({command,mode,isPreview})=>{
 const env=loadEnv(mode,process.cwd(),['SITE_','SOLAVITA_']),password=env.SITE_PASSWORD||env.SOLAVITA_PASSWORD;
 if(!password&&command==='build')console.warn('\n[gate] SITE_PASSWORD chưa đặt: bản build này mở tự do, không hỏi mật khẩu.\n');
 // No VITE_ prefix: only the digest reaches the browser. The dev server has already asked, so the app does not.
 const digest=command==='build'&&password?passwordHash(password):null;
 return {plugins:[passwordGate(password)],define:isPreview?{}:{__GATE_HASH__:JSON.stringify(digest)}};
});
