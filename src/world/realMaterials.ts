import * as T from 'three';

/* =====================================================================
 * Gói A — Physical Realism Material Helpers for SOLAVITA FOH GLBs:
 *  1. Direct 2K PBR map loaders from public/assets/pbr/ (0 extra GLB bytes)
 *  2. Cached procedural micro-imperfection maps:
 *     - smudgeRoughMap: subtle wipe/hand-touch roughness breakup
 *     - porcelainMicroNormal: gentle kiln-fired ceramic glaze undulation
 *     - velvetPileMap: organic velvet nap shading variation
 *     - lampShadeGradientMap: realistic internal bulb glow falloff on shades
 *  3. Safe MeshStandard -> MeshPhysical promotion (cached in WeakMap so
 *     shared materials stay shared and StaticBatch stays fast!)
 *  4. Deterministic per-entity timber tone buckets & marble UV transforms
 * ===================================================================== */

const loader = new T.TextureLoader();
const pbrTexCache = new Map<string, T.Texture>();

export function loadPbrMap(id: string, map: 'diffg' | 'nor' | 'rough', rx: number, ry = rx, srgb = false): T.Texture {
 const key = `${id}/${map}/${rx}x${ry}/${srgb ? 1 : 0}`;
 let t = pbrTexCache.get(key);
 if (!t) {
  t = loader.load(`/assets/pbr/${id}/${map}.jpg`);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.anisotropy = 16;
  if (srgb) t.colorSpace = T.SRGBColorSpace;
  pbrTexCache.set(key, t);
 }
 return t;
}

/** Deterministic PRNG for repeatable procedural micro-maps. */
function makeRng(seed: number) {
 let s = seed >>> 0;
 return () => {
  s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
  return s / 4294967296;
 };
}

/** Smooth periodic value noise in [0, 1] on an N×N grid (100% seamlessly tileable). */
function tileNoise(u: number, v: number, grid: Float32Array, N: number): number {
 const fx = (((u % 1) + 1) % 1) * N;
 const fy = (((v % 1) + 1) % 1) * N;
 const x0 = Math.floor(fx) % N, x1 = (x0 + 1) % N;
 const y0 = Math.floor(fy) % N, y1 = (y0 + 1) % N;
 const tx = fx - Math.floor(fx), ty = fy - Math.floor(fy);
 const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
 const a = grid[y0 * N + x0], b = grid[y0 * N + x1];
 const c = grid[y1 * N + x0], d = grid[y1 * N + x1];
 return (a + (b - a) * sx) + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sy;
}

function makeNoiseGrid(N: number, seed: number): Float32Array {
 const r = makeRng(seed);
 const g = new Float32Array(N * N);
 for (let i = 0; i < g.length; i++) g[i] = r();
 return g;
}

const procCache = new Map<string, T.Texture>();

/** Multi-octave subtle wipe/fingerprint roughness breakup map (linear).
 *  Values span ~0.58..1.00 so roughness * map creates realistic micro-sheen variation. */
export function smudgeRoughMap(rx = 4, ry = rx): T.Texture {
 const key = `smudge/${rx}x${ry}`;
 const hit = procCache.get(key);
 if (hit) return hit;

 const S = 256;
 const c = document.createElement('canvas');
 c.width = c.height = S;
 const ctx = c.getContext('2d')!;
 const img = ctx.createImageData(S, S);
 const g1 = makeNoiseGrid(6, 101), g2 = makeNoiseGrid(14, 202), g3 = makeNoiseGrid(32, 303);
 for (let y = 0; y < S; y++) {
  for (let x = 0; x < S; x++) {
   const u = x / S, v = y / S;
   // Subtle broad wipe streaks + fine touch smudges
   const n = tileNoise(u, v, g1, 6) * 0.52 + tileNoise(u * 1.4, v * 0.7, g2, 14) * 0.30 + tileNoise(u, v, g3, 32) * 0.18;
   const val = Math.round(T.MathUtils.clamp(0.56 + n * 0.44, 0.52, 1.0) * 255);
   const idx = (y * S + x) * 4;
   img.data[idx] = img.data[idx + 1] = img.data[idx + 2] = val;
   img.data[idx + 3] = 255;
  }
 }
 ctx.putImageData(img, 0, 0);
 const t = new T.CanvasTexture(c);
 t.wrapS = t.wrapT = T.RepeatWrapping;
 t.repeat.set(rx, ry);
 t.anisotropy = 16;
 procCache.set(key, t);
 return t;
}

/** Gentle kiln-fired porcelain / glazed ceramic 'orange-peel' tangent-space normal map. */
export function porcelainMicroNormal(rx = 5, ry = rx): T.Texture {
 const key = `porcelainNor/${rx}x${ry}`;
 const hit = procCache.get(key);
 if (hit) return hit;

 const S = 256;
 const g1 = makeNoiseGrid(10, 404), g2 = makeNoiseGrid(22, 505);
 const h = new Float32Array(S * S);
 for (let y = 0; y < S; y++) {
  for (let x = 0; x < S; x++) {
   const u = x / S, v = y / S;
   h[y * S + x] = tileNoise(u, v, g1, 10) * 0.65 + tileNoise(u, v, g2, 22) * 0.35;
  }
 }
 const c = document.createElement('canvas');
 c.width = c.height = S;
 const ctx = c.getContext('2d')!;
 const img = ctx.createImageData(S, S);
 const strength = 1.65;
 for (let y = 0; y < S; y++) {
  const ym = (y - 1 + S) % S, yp = (y + 1) % S;
  for (let x = 0; x < S; x++) {
   const xm = (x - 1 + S) % S, xp = (x + 1) % S;
   const dx = (h[y * S + xp] - h[y * S + xm]) * strength;
   const dy = (h[yp * S + x] - h[ym * S + x]) * strength;
   const inv = 1 / Math.hypot(dx, dy, 1);
   const idx = (y * S + x) * 4;
   img.data[idx] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
   img.data[idx + 1] = Math.round((dy * inv * 0.5 + 0.5) * 255);
   img.data[idx + 2] = Math.round((inv * 0.5 + 0.5) * 255);
   img.data[idx + 3] = 255;
  }
 }
 ctx.putImageData(img, 0, 0);
 const t = new T.CanvasTexture(c);
 t.wrapS = t.wrapT = T.RepeatWrapping;
 t.repeat.set(rx, ry);
 t.anisotropy = 16;
 procCache.set(key, t);
 return t;
}

/** Organic velvet nap cloudiness map (sRGB) mimicking directional pile brushed by real hands/seating. */
export function velvetPileMap(rx = 2.2, ry = rx): T.Texture {
 const key = `velvetPile/${rx}x${ry}`;
 const hit = procCache.get(key);
 if (hit) return hit;

 const S = 256;
 const c = document.createElement('canvas');
 c.width = c.height = S;
 const ctx = c.getContext('2d')!;
 const img = ctx.createImageData(S, S);
 const g1 = makeNoiseGrid(5, 606), g2 = makeNoiseGrid(12, 707), g3 = makeNoiseGrid(28, 808);
 for (let y = 0; y < S; y++) {
  for (let x = 0; x < S; x++) {
   const u = x / S, v = y / S;
   // Soft directional clouds of brushed pile + micro weave fiber jitter
   const n = tileNoise(u, v * 0.85, g1, 5) * 0.58 + tileNoise(u * 1.3, v, g2, 12) * 0.28 + tileNoise(u, v, g3, 28) * 0.14;
   const val = Math.round(T.MathUtils.clamp(0.84 + n * 0.24, 0.78, 1.0) * 255);
   const idx = (y * S + x) * 4;
   img.data[idx] = img.data[idx + 1] = img.data[idx + 2] = val;
   img.data[idx + 3] = 255;
  }
 }
 ctx.putImageData(img, 0, 0);
 const t = new T.CanvasTexture(c);
 t.colorSpace = T.SRGBColorSpace;
 t.wrapS = t.wrapT = T.RepeatWrapping;
 t.repeat.set(rx, ry);
 t.anisotropy = 16;
 procCache.set(key, t);
 return t;
}

/** Realistic vertical illumination gradient for silk/opal lamp shades:
 *  bright warm hotspot around internal bulb (v ≈ 0.44), rolling off naturally toward top & bottom brass rings. */
export function lampShadeGradientMap(): T.Texture {
 const key = 'lampShadeGrad';
 const hit = procCache.get(key);
 if (hit) return hit;

 const W = 64, H = 128;
 const c = document.createElement('canvas');
 c.width = W; c.height = H;
 const ctx = c.getContext('2d')!;
 const img = ctx.createImageData(W, H);
 for (let y = 0; y < H; y++) {
  // Canvas y=0 is top (v=1 in GL flipY=true), y=H-1 is bottom (v=0)
  const v = 1 - y / (H - 1);
  // Gaussian-like internal bulb hotspot centered slightly below midline (v = 0.44)
  const dist = (v - 0.44) / 0.42;
  const bell = Math.exp(-dist * dist * 1.45);
  // Darken gently right next to the top & bottom brass trim rings (shadow lip)
  const rimShade = (1 - 0.26 * Math.exp(-Math.pow(v / 0.10, 2))) * (1 - 0.34 * Math.exp(-Math.pow((1 - v) / 0.12, 2)));
  const baseLum = (0.34 + 0.66 * bell) * rimShade;
  for (let x = 0; x < W; x++) {
   // Subtle horizontal silk slub micro-variation (100% seamless around 360° with zero atan2 wrap seam)
   const slub = 1 - 0.025 * Math.sin(v * Math.PI * 38) * Math.sin(x / W * Math.PI * 2);
   const lum = T.MathUtils.clamp(baseLum * slub, 0.18, 1.0);
   // Slightly warmer amber tint toward the dim top/bottom edges, incandescent ivory-gold at the hot core
   const r = Math.round(lum * 255);
   const g = Math.round(lum * (0.86 + 0.12 * bell) * 255);
   const b = Math.round(lum * (0.64 + 0.24 * bell) * 255);
   const idx = (y * W + x) * 4;
   img.data[idx] = r; img.data[idx + 1] = g; img.data[idx + 2] = b; img.data[idx + 3] = 255;
  }
 }
 ctx.putImageData(img, 0, 0);
 const t = new T.CanvasTexture(c);
 t.colorSpace = T.SRGBColorSpace;
 t.wrapS = T.RepeatWrapping;
 t.wrapT = T.ClampToEdgeWrapping;
 t.anisotropy = 8;
 procCache.set(key, t);
 return t;
}

/** Normalizes UV.y to [0..1] along local Y height (preserving existing UV.x to avoid any wrap seam)
 *  so lampShadeGradientMap aligns accurately on every pendant, sconce, floor lamp & table lamp! */
export function normalizeShadeUV(geo: T.BufferGeometry) {
 if (geo.userData.shadeUvNorm) return;
 geo.userData.shadeUvNorm = true;
 geo.computeBoundingBox();
 const bb = geo.boundingBox;
 if (!bb) return;
 const spanY = Math.max(1e-4, bb.max.y - bb.min.y);
 const pos = geo.getAttribute('position');
 let uv = geo.getAttribute('uv');
 const hadUv = !!uv;
 if (!uv) {
  uv = new T.BufferAttribute(new Float32Array(pos.count * 2), 2);
  geo.setAttribute('uv', uv);
 }
 for (let i = 0; i < pos.count; i++) {
  const u = hadUv ? uv.getX(i) : 0.5;
  const v = T.MathUtils.clamp((pos.getY(i) - bb.min.y) / spanY, 0, 1);
  uv.setXY(i, u, v);
 }
 uv.needsUpdate = true;
}

const promotedMap = new WeakMap<T.Material, T.MeshPhysicalMaterial>();

/** Returns an already-promoted physical clone for `m` if one exists (without creating a new one). */
export function getPromoted(m: T.Material): T.MeshPhysicalMaterial | undefined {
 return promotedMap.get(m);
}

/** Promotes a MeshStandardMaterial to MeshPhysicalMaterial once per source material (preserving shared refs for StaticBatch!). */
export function ensurePhysical(mesh: T.Mesh): T.MeshPhysicalMaterial | null {
 const m = mesh.material;
 if (m instanceof T.MeshPhysicalMaterial) return m;
 if (!(m instanceof T.MeshStandardMaterial)) return null;
 let phys = promotedMap.get(m);
 if (!phys) {
  phys = new T.MeshPhysicalMaterial({
   name: m.name,
   color: m.color.clone(),
   roughness: m.roughness,
   metalness: m.metalness,
   map: m.map,
   normalMap: m.normalMap,
   normalScale: m.normalScale.clone(),
   roughnessMap: m.roughnessMap,
   metalnessMap: m.metalnessMap,
   aoMap: m.aoMap,
   aoMapIntensity: m.aoMapIntensity,
   emissive: m.emissive.clone(),
   emissiveIntensity: m.emissiveIntensity,
   emissiveMap: m.emissiveMap,
   transparent: m.transparent,
   opacity: m.opacity,
   alphaTest: m.alphaTest,
   side: m.side,
   depthWrite: m.depthWrite,
   envMapIntensity: m.envMapIntensity,
  });
  promotedMap.set(m, phys);
 }
 mesh.material = phys;
 return phys;
}

/** Fast deterministic integer hash (FNV-1a) for stable per-instance variation. */
export function hashEntityId(id: string): number {
 let h = 2166136261;
 for (let i = 0; i < id.length; i++) {
  h ^= id.charCodeAt(i);
  h = Math.imul(h, 16777619);
 }
 return h >>> 0;
}

const timberVariants = new WeakMap<T.Material, T.MeshStandardMaterial[]>();
// 4 subtle natural hardwood tone variations (±3.5% lightness & warm/cool veneer shift)
const TIMBER_SHIFTS: readonly [number, number, number][] = [
 [1.00, 1.00, 1.00],
 [1.04, 1.02, 0.99],
 [0.95, 0.96, 0.98],
 [1.02, 0.98, 0.95],
];

/** Returns 1 of 4 cached subtle wood/fabric tone variants so repeated tables & chairs break CG clone uniformity. */
export function getTimberToneVariant(mat: T.MeshStandardMaterial, seed: number): T.MeshStandardMaterial {
 const idx = seed & 3;
 if (idx === 0) return mat;
 let list = timberVariants.get(mat);
 if (!list) {
  list = TIMBER_SHIFTS.map(([r, g, b], i) => {
   if (i === 0) return mat;
   const c = mat.clone();
   c.color.multiply(new T.Color(r, g, b));
   c.roughness = T.MathUtils.clamp(c.roughness * (0.96 + i * 0.03), 0.05, 1);
   return c;
  });
  timberVariants.set(mat, list);
 }
 return list[idx];
}
