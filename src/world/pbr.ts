import * as T from 'three';
import manifest from '../data/pbrManifest.json';

/* =====================================================================
 * Photographic PBR finishes (CC0 Poly Haven sets, scripts/fetch-pbr-textures.py).
 * Each set ships a grey detail map (diffg), an OpenGL normal map and a roughness map.
 * A material multiplies the grey detail by the requested colour, so grain, weave and
 * relief stay photographic while each theme keeps its own palette.
 * Geometry UVs are in metres (themeKit.metricUV); a set repeats every `size` metres.
 * ===================================================================== */

type Entry={size:number[];maps:string[];mean:number[];gray?:number;roughMean:number};
const SETS=manifest as Record<string,Entry>;
export type PbrId=keyof typeof manifest;

const loader=new T.TextureLoader();
const textures=new Map<string,T.Texture>();
function texture(id:string,map:string,period:[number,number],srgb:boolean){
 const key=`${id}/${map}/${period[0]}x${period[1]}`;let t=textures.get(key);
 if(!t){
  t=loader.load(`/assets/pbr/${id}/${map}.jpg`);
  t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(1/period[0],1/period[1]);t.anisotropy=16;
  if(srgb)t.colorSpace=T.SRGBColorSpace;
  textures.set(key,t);
 }
 return t;
}

export interface PbrOptions{
 /** Target albedo (CSS colour). Omit for untinted metals. */
 color?:string;
 /** Metres covered by one repeat; defaults to the set's real size. */
 period?:number|[number,number];
 /** Average roughness wanted; the map keeps its variation around it. */
 roughness?:number;
 metalness?:number;
 normalScale?:number;
 /** Physical extras (clear coat for lacquer and polished stone, sheen for velvet). */
 clearcoat?:number;clearcoatRoughness?:number;
 sheen?:number;sheenColor?:string;sheenRoughness?:number;
 side?:T.Side;
}

const materials=new Map<string,T.MeshPhysicalMaterial>();
export function pbr(id:PbrId,o:PbrOptions={}){
 const key=id+JSON.stringify(o);let m=materials.get(key);if(m)return m;
 const e=SETS[id];
 const per:[number,number]=o.period===undefined?[e.size[0],e.size[1]]:typeof o.period==='number'?[o.period,o.period]:o.period;
 m=new T.MeshPhysicalMaterial({
  metalness:o.metalness??0,
  roughness:(o.roughness??e.roughMean)/e.roughMean,
  roughnessMap:texture(id,'rough',per,false),
  normalMap:texture(id,'nor',per,false),
  normalScale:new T.Vector2(o.normalScale??1,o.normalScale??1),
  clearcoat:o.clearcoat??0,clearcoatRoughness:o.clearcoatRoughness??.08,
  sheen:o.sheen??0,sheenRoughness:o.sheenRoughness??.5,
  side:o.side??T.FrontSide,
 });
 if(e.maps.includes('diffg')){
  m.map=texture(id,'diffg',per,true);
  // Grey detail × colour / its mean = the requested colour on average.
  m.color=new T.Color(o.color??'#ffffff').multiplyScalar(1/(e.gray??.2));
 }else if(o.color)m.color=new T.Color(o.color);
 if(o.sheen)m.sheenColor=new T.Color(o.sheenColor??o.color??'#ffffff');
 materials.set(key,m);return m;
}

/** Brushed stainless steel (grain along u). */
export const stainless=(color='#c4cbcb',roughness=.3)=>pbr('brushed_steel',{color,metalness:1,roughness,normalScale:.6,period:.5});
