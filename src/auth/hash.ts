/* Password digest for the entry gate. Plain JS on purpose: crypto.subtle is missing on http:// LAN addresses, and
 * vite.config.ts uses this same function at build time. */
const K:number[]=[],H0:number[]=[];
for(let n=2;K.length<64;n++){
 let prime=true;for(let d=2;d*d<=n;d++)if(n%d===0){prime=false;break;}
 if(!prime)continue;
 const frac=(x:number)=>((x-Math.floor(x))*2**32)|0;
 if(H0.length<8)H0.push(frac(Math.sqrt(n)));
 K.push(frac(Math.cbrt(n)));
}
const rotr=(x:number,n:number)=>(x>>>n)|(x<<(32-n));

export function sha256(data:Uint8Array):Uint8Array{
 const blocks=(data.length+9+63)>>6,buf=new Uint8Array(blocks*64),view=new DataView(buf.buffer);
 buf.set(data);buf[data.length]=0x80;view.setUint32(buf.length-4,data.length*8);
 const h=H0.slice(),w=new Int32Array(64);
 for(let p=0;p<buf.length;p+=64){
  for(let i=0;i<16;i++)w[i]=view.getInt32(p+i*4);
  for(let i=16;i<64;i++){const a=w[i-15],b=w[i-2];w[i]=w[i-16]+(rotr(a,7)^rotr(a,18)^(a>>>3))+w[i-7]+(rotr(b,17)^rotr(b,19)^(b>>>10));}
  let [a,b,c,d,e,f,g,k]=h;
  for(let i=0;i<64;i++){
   const t1=(k+(rotr(e,6)^rotr(e,11)^rotr(e,25))+((e&f)^(~e&g))+K[i]+w[i])|0,t2=((rotr(a,2)^rotr(a,13)^rotr(a,22))+((a&b)^(a&c)^(b&c)))|0;
   k=g;g=f;f=e;e=(d+t1)|0;d=c;c=b;b=a;a=(t1+t2)|0;
  }
  [a,b,c,d,e,f,g,k].forEach((v,i)=>{h[i]=(h[i]+v)|0;});
 }
 const out=new Uint8Array(32),ov=new DataView(out.buffer);h.forEach((v,i)=>ov.setInt32(i*4,v));return out;
}

const ROUNDS=20000;
/** Salted, stretched digest of a password (hex). */
export function passwordHash(password:string):string{
 const enc=new TextEncoder(),salt=enc.encode('solavita.gate:'+password.normalize('NFC'));
 let d=sha256(salt);const buf=new Uint8Array(32+salt.length);buf.set(salt,32);
 for(let i=0;i<ROUNDS;i++){buf.set(d);d=sha256(buf);}
 return Array.from(d,b=>b.toString(16).padStart(2,'0')).join('');
}
