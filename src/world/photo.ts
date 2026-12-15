import * as T from 'three';
import manifest from '../data/photoManifest.json';
import {PALETTE} from '../data/themes';

/* =====================================================================
 * Finishes cut from the theme reference photos (scripts/extract-photo-assets.py):
 * the Royal Indochine navy-and-gold botanical carpet, the gold-leaf and ink-wash
 * pine murals, grasscloth and Portoro black-gold marble.
 * Geometry UVs are in metres (themeKit.metricUV) unless a caller sets its own repeat.
 * ===================================================================== */

type Entry={size:number[];maps:string[];mean:number[]};
const SETS=manifest as Record<string,Entry>;
export type PhotoId=keyof typeof manifest;
export const photoSize=(id:PhotoId)=>SETS[id].size as [number,number];

const loader=new T.TextureLoader();
const cache=new Map<string,T.Texture>();
/** A photo map; `repeat` overrides the metric repeat (e.g. a painting stretched once over a plane). */
export function photoMap(id:PhotoId,map:'diff'|'nor'='diff',repeat?:[number,number]){
 const s=SETS[id].size,r=repeat??[1/s[0],1/s[1]],key=`${id}/${map}/${r.join('x')}`;
 let t=cache.get(key);
 if(!t){
  t=loader.load(`/assets/photo/${id}/${map}.jpg`);
  t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(r[0],r[1]);t.anisotropy=16;
  if(map==='diff')t.colorSpace=T.SRGBColorSpace;
  cache.set(key,t);
 }
 return t;
}

const materials=new Map<string,T.MeshPhysicalMaterial>();
function cached(key:string,make:()=>T.MeshPhysicalMaterial){let m=materials.get(key);if(!m){m=make();materials.set(key,m);}return m;}

/** Hand-tufted carpet: deep matt pile, the pattern raised by the normal map.
 * The face is the navy-and-gold bird-and-vine design from the MAP THẢM sheets. */
export const CARPET:PhotoId='rug_birds';
export const carpet=(repeat?:[number,number],id:PhotoId=CARPET)=>cached('carpet'+id+repeat,()=>new T.MeshPhysicalMaterial({
 map:photoMap(id,'diff',repeat),normalMap:photoMap(id,'nor',repeat),normalScale:new T.Vector2(.8,.8),
 roughness:.95,sheen:.6,sheenColor:new T.Color('#3a4266'),sheenRoughness:.8,polygonOffset:true,polygonOffsetFactor:-8}));

/** Polished Portoro marble (black with gold and white veins). */
export const portoro=()=>cached('portoro',()=>PALETTE?.column==='noir'
 // Hắc Mộc: whole walls of it, so warmer veins and a softer polish (a mirror finish turns them grey).
 ?new T.MeshPhysicalMaterial({map:photoMap('portoro'),color:new T.Color(2.9,2.3,1.55),roughness:.3,clearcoat:.35,clearcoatRoughness:.12})
 :new T.MeshPhysicalMaterial({map:photoMap('portoro'),color:new T.Color(1.7,1.7,1.7),roughness:.14,clearcoat:1,clearcoatRoughness:.03}));

/** Woven grasscloth, retinted to `color` on average so each wall keeps its palette tone. */
export const grasscloth=(color:string)=>cached('grass'+color,()=>{
 const m=SETS.grasscloth.mean,c=new T.Color(color);
 return new T.MeshPhysicalMaterial({map:photoMap('grasscloth'),normalMap:photoMap('grasscloth','nor'),normalScale:new T.Vector2(.5,.5),
  color:new T.Color(c.r/m[0],c.g/m[1],c.b/m[2]),roughness:.85,sheen:.35,sheenColor:new T.Color(color),sheenRoughness:.6});
});

/** A mural photo stretched once over its frame. */
export const mural=(id:'pine_gold'|'pine_ink')=>cached('mural'+id,()=>new T.MeshPhysicalMaterial({map:photoMap(id,'diff',[1,1]),roughness:id==='pine_gold'?.45:.85,metalness:0,clearcoat:id==='pine_gold'?.25:0}));
export const muralAspect=(id:'pine_gold'|'pine_ink')=>SETS[id].size[0]/SETS[id].size[1];

/** Vase skins unrolled from the gallery close-up; on a turned body u runs round the turn
 * (the ~100° strip mirrored four times) and v from foot to rim. */
export type SkinId='vase_kutani'|'vase_satsuma'|'vase_bronze';
export const vaseSkin=(id:SkinId)=>cached('skin'+id,()=>{
 const t=loader.load(`/assets/photo/${id}/diff.jpg`);t.colorSpace=T.SRGBColorSpace;t.anisotropy=16;
 t.wrapS=T.MirroredRepeatWrapping;t.wrapT=T.ClampToEdgeWrapping;t.repeat.set(4,1);
 return id==='vase_bronze'
  ?new T.MeshPhysicalMaterial({map:t,roughness:.5,metalness:.35,clearcoat:.3,clearcoatRoughness:.4})
  :new T.MeshPhysicalMaterial({map:t,roughness:.32,clearcoat:1,clearcoatRoughness:.05});
});

/** Chinoiserie silk (MAP THẢM hand-painted repeat on gold grasscloth) for the Indochine columns; metric UVs. */
export const silk=()=>cached('silk',()=>new T.MeshPhysicalMaterial({map:photoMap('silk_chino'),normalMap:photoMap('silk_chino','nor'),normalScale:new T.Vector2(.35,.35),
 color:new T.Color(1.08,1.06,1.02),roughness:.62,sheen:.6,sheenColor:new T.Color('#f2dcb0'),sheenRoughness:.45}));

/** Teal chinoiserie silk (MAP THẢM) for the lounge feature panel; metric UVs. */
export const silkTeal=()=>cached('silkTeal',()=>new T.MeshPhysicalMaterial({map:photoMap('silk_teal'),normalMap:photoMap('silk_teal','nor'),normalScale:new T.Vector2(.35,.35),
 roughness:.6,sheen:.6,sheenColor:new T.Color('#9fc4bc'),sheenRoughness:.45}));
/** Navy blossom cotton (MAP THẢM) for scatter cushions: printed weave with a soft sheen; metric UVs. */
export const blossomFabric=()=>cached('blossom',()=>new T.MeshPhysicalMaterial({map:photoMap('fabric_blossom'),normalMap:photoMap('fabric_blossom','nor'),normalScale:new T.Vector2(.5,.5),
 roughness:.85,sheen:.7,sheenColor:new T.Color('#6f86c4'),sheenRoughness:.6}));

/** Gold-ground pine painting (MAP THẢM) for the Lumière bar wall, stretched once over its canvas. */
export const art=()=>cached('art',()=>new T.MeshPhysicalMaterial({map:photoMap('art_pine','diff',[1,1]),roughness:.5,clearcoat:.3,clearcoatRoughness:.25}));
export const artAspect=()=>SETS.art_pine.size[0]/SETS.art_pine.size[1];

/** Landscape painting (gallery feature artwork), stretched once over its canvas. */
export const landscape=()=>cached('landscape',()=>new T.MeshPhysicalMaterial({map:photoMap('landscape','diff',[1,1]),roughness:.55,clearcoat:.35,clearcoatRoughness:.3}));
export const landscapeAspect=()=>SETS.landscape.size[0]/SETS.landscape.size[1];
