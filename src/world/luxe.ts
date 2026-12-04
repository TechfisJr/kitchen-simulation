import * as T from 'three';
import manifest from '../data/stoneManifest.json';

/* =====================================================================
 * Lumière theme stones (CC0 ambientCG scans, scripts/fetch-stone-textures.py), kept in their own colour:
 *  - Marble012: Calacatta-type white marble with grey veins (tops, counters, lobby floor),
 *  - Onyx013:   black onyx with gold and white banding (column cladding),
 *  - Onyx007:   honey onyx, lit from behind on the bar front.
 * Geometry UVs are in metres (themeKit.metricUV); a set repeats every `size` metres unless a period is given.
 * ===================================================================== */

type StoneId=keyof typeof manifest;
const SETS=manifest as Record<StoneId,{size:number[]}>;
const loader=new T.TextureLoader();
const textures=new Map<string,T.Texture>();
function map(id:StoneId,kind:'diff'|'nor'|'rough',period:number){
 const key=`${id}/${kind}/${period}`;let t=textures.get(key);
 if(!t){t=loader.load(`/assets/stone/${id}/${kind}.jpg`);t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(1/period,1/period);t.anisotropy=8;
  if(kind==='diff')t.colorSpace=T.SRGBColorSpace;textures.set(key,t);}
 return t;
}
const cache=new Map<string,T.MeshPhysicalMaterial>();
function cached(key:string,make:()=>T.MeshPhysicalMaterial){let m=cache.get(key);if(!m){m=make();cache.set(key,m);}return m;}

/** Polished stone: the scan's colour, relief and roughness under a mirror clear coat. */
function polished(id:StoneId,period=SETS[id].size[0],rough=.6){
 return cached(`${id}${period}${rough}`,()=>new T.MeshPhysicalMaterial({map:map(id,'diff',period),normalMap:map(id,'nor',period),normalScale:new T.Vector2(.3,.3),
  roughnessMap:map(id,'rough',period),roughness:rough,clearcoat:1,clearcoatRoughness:.03,envMapIntensity:1.2}));
}
/** Calacatta white marble (tops, counters, lobby floor). */
export const calacatta=(period?:number)=>polished('Marble012',period);
/** Black-and-gold onyx (column cladding), book-matched scale. */
export const onyxBlack=()=>polished('Onyx013',1.4,.5);
/** Honey onyx lit from behind: its own banding glows through, darker veins stay dense. */
export const onyxLit=(lamp:string)=>cached('onyxLit'+lamp,()=>{const m=polished('Onyx007',1.2,.5).clone();
 m.emissiveMap=map('Onyx007','diff',1.2);m.emissive=new T.Color(lamp);m.emissiveIntensity=1.1;return m;});
