import {defineConfig,loadEnv} from 'vite';
import {passwordHash} from './src/auth/hash';

export default defineConfig(({command,mode})=>{
 // No VITE_ prefix: only the digest reaches the browser, never the password itself.
 const password=loadEnv(mode,process.cwd(),'SITE_').SITE_PASSWORD;
 if(!password&&command==='build')console.warn('\n[gate] SITE_PASSWORD chưa đặt: bản build này mở tự do, không hỏi mật khẩu.\n');
 return {define:{__GATE_HASH__:JSON.stringify(password?passwordHash(password):null)}};
});
