// Camera route planning for the walkthrough film, on a 10 cm grid of the floor sampled from the app's own navigation.
// The camera is a person with a steadicam: it walks along the middle of corridors and doorways (kept away from walls,
// furniture and people by a clearance cost), stops where a room opens up, and never stares into a wall: every frame
// the heading is bent towards the directions with the deepest view.
const INF = 1e20;

/** Exact Euclidean distance transform (Felzenszwalb-Huttenlocher) of a 0/1 grid: metres to the nearest blocked cell. */
export function edt(blocked, W, H, cell) {
 const f = new Float64Array(W * H);
 for (let i = 0; i < W * H; i++) f[i] = blocked[i] ? 0 : INF;
 const n = Math.max(W, H), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1), g = new Float64Array(n);
 const pass = (len, get, set) => {
  for (let q = 0; q < len; q++) g[q] = get(q);
  let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
  for (let q = 1; q < len; q++) {
   let s;
   while (true) { const p = v[k]; s = ((g[q] + q * q) - (g[p] + p * p)) / (2 * q - 2 * p); if (s <= z[k] && k > 0) k--; else break; }
   if (s <= z[k]) { v[0] = q; z[0] = -INF; z[1] = INF; k = 0; continue; }
   k++; v[k] = q; z[k] = s; z[k + 1] = INF;
  }
  k = 0;
  for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; const p = v[k]; d[q] = (q - p) * (q - p) + g[p]; }
  for (let q = 0; q < len; q++) set(q, d[q]);
 };
 for (let y = 0; y < H; y++) pass(W, x => f[y * W + x], (x, val) => { f[y * W + x] = val; });
 for (let x = 0; x < W; x++) pass(H, y => f[y * W + x], (y, val) => { f[y * W + x] = val; });
 const out = new Float32Array(W * H);
 for (let i = 0; i < W * H; i++) out[i] = Math.sqrt(f[i]) * cell;
 return out;
}

export function makeGrid(data) {
 const { W, H } = data, cell = .1;
 const free = Uint8Array.from(data.free, c => +c), tall = Uint8Array.from(data.tall, c => +c);
 const blocked = free.map(v => 1 - v);
 // clearance: distance from the camera's 12 cm body to the nearest obstacle (the grid already holds that body radius)
 const clear = edt(blocked, W, H, cell).map(v => v + .12 - cell / 2);
 const wall = edt(tall, W, H, cell);
 return { W, H, cell, free, tall, clear, wall, people: new Float32Array(W * H).fill(99) };
}
const idx = (G, x, y) => { const i = Math.floor(x / G.cell), j = Math.floor(y / G.cell); return i < 0 || j < 0 || i >= G.W || j >= G.H ? -1 : j * G.W + i; };
export const at = (G, f, x, y) => { const i = idx(G, x, y); return i < 0 ? 0 : f[i]; };
const pos = (G, i) => [(i % G.W + .5) * G.cell, (Math.floor(i / G.W) + .5) * G.cell];

/** Distance (m) from every cell to the nearest still person; standing people count .35 m bigger (their head is at the lens). */
export function setPeople(G, people) {
 G.people.fill(99);
 for (const p of people) {
  const r = 2.6, extra = p.standing ? .35 : 0;
  const i0 = Math.max(0, Math.floor((p.x - r) / G.cell)), i1 = Math.min(G.W - 1, Math.floor((p.x + r) / G.cell));
  const j0 = Math.max(0, Math.floor((p.z - r) / G.cell)), j1 = Math.min(G.H - 1, Math.floor((p.z + r) / G.cell));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
   const [x, y] = pos(G, j * G.W + i), d = Math.max(0, Math.hypot(x - p.x, y - p.z) - extra), k = j * G.W + i;
   if (d < G.people[k]) G.people[k] = d;
  }
 }
}

const MIN_CLEAR = .3, MIN_PEOPLE = .62;
/** Cost of one metre through cell k: grows as the lens nears walls, furniture or people. */
function costAt(G, k, relax) {
 const c = G.clear[k], w = G.wall[k], p = G.people[k];
 if (!G.free[k] || c < MIN_CLEAR * relax || p < MIN_PEOPLE * relax) return INF;
 const a = Math.max(0, (1.0 - c) / 1.0), b = Math.max(0, (1.3 - w) / 1.3), q = Math.max(0, (2.0 - p) / 2.0);
 return 1 + 7 * a * a + 5 * b * b + 10 * q * q;
}

/** Nearest cell that the camera may stand in (relaxed constraints near a start or a goal). */
export function snap(G, pt, relax = 1, maxR = 2.5) {
 let best = null, bd = INF;
 const r = Math.ceil(maxR / G.cell), i0 = Math.floor(pt[0] / G.cell), j0 = Math.floor(pt[1] / G.cell);
 for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
  const i = i0 + di, j = j0 + dj; if (i < 0 || j < 0 || i >= G.W || j >= G.H) continue;
  const k = j * G.W + i; if (costAt(G, k, relax) >= INF) continue;
  const d = Math.hypot(di, dj) * G.cell - .25 * Math.min(G.clear[k], 1);
  if (d < bd) { bd = d; best = pos(G, k); }
 }
 return best;
}

class Heap { constructor() { this.k = []; this.f = []; }
 push(k, f) { const a = this.k, b = this.f; let i = a.length; a.push(k); b.push(f); while (i) { const p = (i - 1) >> 1; if (b[p] <= f) break; a[i] = a[p]; b[i] = b[p]; i = p; } a[i] = k; b[i] = f; }
 pop() { const a = this.k, b = this.f, top = a[0], lk = a.pop(), lf = b.pop(); if (a.length) { let i = 0; while (2 * i + 1 < a.length) { let c = 2 * i + 1; if (c + 1 < a.length && b[c + 1] < b[c]) c++; if (lf <= b[c]) break; a[i] = a[c]; b[i] = b[c]; i = c; } a[i] = lk; b[i] = lf; } return top; }
 get size() { return this.k.length; } }

/** A* over the cost field; returns world points (cell centres) or null. */
export function astar(G, from, to, relax = 1) {
 const s = idx(G, ...from), g = idx(G, ...to); if (s < 0 || g < 0) return null;
 const N = G.W * G.H, cost = new Float32Array(N).fill(INF), prev = new Int32Array(N).fill(-1), done = new Uint8Array(N), h = new Heap();
 const gx = g % G.W, gy = Math.floor(g / G.W);
 cost[s] = 0; h.push(s, 0);
 const nb = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
 while (h.size) {
  const k = h.pop(); if (done[k]) continue; done[k] = 1;
  if (k === g) { const out = []; for (let c = k; c >= 0; c = prev[c]) out.unshift(pos(G, c)); out[0] = from; out[out.length - 1] = to; return out; }
  const x = k % G.W, y = Math.floor(k / G.W);
  for (const [dx, dy, L] of nb) {
   const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= G.W || ny >= G.H) continue;
   const n = ny * G.W + nx; if (done[n]) continue;
   const c = costAt(G, n, n === g || k === s ? Math.min(relax, .5) : relax); if (c >= INF) continue;
   if (dx && dy && (costAt(G, y * G.W + nx, relax) >= INF || costAt(G, ny * G.W + x, relax) >= INF)) continue;
   const nc = cost[k] + L * G.cell * c;
   if (nc < cost[n]) { cost[n] = nc; prev[n] = k; h.push(n, nc + Math.hypot(nx - gx, ny - gy) * G.cell); }
  }
 }
 return null;
}

const okAt = (G, p, floor) => { const k = idx(G, ...p); return k >= 0 && G.free[k] && G.clear[k] >= floor.c && G.people[k] >= floor.p; };
/** Relaxes the cell staircase into a calm curve without giving up clearance. */
export function smoothPath(G, pts) {
 let p = pts.filter((_, i) => i % 3 === 0 || i === pts.length - 1).map(q => [...q]);
 if (p.length < 3) return resample(pts);
 for (let it = 0; it < 220; it++) {
  for (let i = 1; i < p.length - 1; i++) {
   const m = [(p[i - 1][0] + p[i + 1][0]) / 2, (p[i - 1][1] + p[i + 1][1]) / 2];
   const q = [p[i][0] + .5 * (m[0] - p[i][0]), p[i][1] + .5 * (m[1] - p[i][1])];
   const k0 = idx(G, ...p[i]), floor = { c: Math.min(MIN_CLEAR + .08, k0 < 0 ? 0 : G.clear[k0]), p: Math.min(MIN_PEOPLE + .2, k0 < 0 ? 0 : G.people[k0]) };
   if (okAt(G, q, floor)) p[i] = q;
  }
 }
 return resample(p);
}
export function resample(pts, step = .05) {
 const out = [pts[0]]; let carry = 0;
 for (let i = 0; i < pts.length - 1; i++) {
  const a = pts[i], b = pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); let s = step - carry;
  while (s <= L) { out.push([a[0] + (b[0] - a[0]) * s / L, a[1] + (b[1] - a[1]) * s / L]); s += step; }
  carry = L - (s - step);
 }
 if (Math.hypot(out.at(-1)[0] - pts.at(-1)[0], out.at(-1)[1] - pts.at(-1)[1]) > .01) out.push(pts.at(-1));
 return out;
}

/** Cost-to-reach map from a point (Dijkstra over the same cost field), for choosing where to stop in a room. */
export function reach(G, from, relax = 1) {
 const s = idx(G, ...from); const N = G.W * G.H, cost = new Float32Array(N).fill(INF), prev = new Int32Array(N).fill(-1), done = new Uint8Array(N), h = new Heap();
 if (s < 0) return { cost, prev };
 cost[s] = 0; h.push(s, 0);
 const nb = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
 while (h.size) {
  const k = h.pop(); if (done[k]) continue; done[k] = 1;
  const x = k % G.W, y = Math.floor(k / G.W);
  for (const [dx, dy, L] of nb) {
   const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= G.W || ny >= G.H) continue;
   const n = ny * G.W + nx; if (done[n]) continue;
   const c = costAt(G, n, k === s ? Math.min(relax, .5) : relax); if (c >= INF) continue;
   if (dx && dy && (costAt(G, y * G.W + nx, relax) >= INF || costAt(G, ny * G.W + x, relax) >= INF)) continue;
   const nc = cost[k] + L * G.cell * c; if (nc < cost[n]) { cost[n] = nc; prev[n] = k; h.push(n, nc); }
  }
 }
 return { cost, prev, from };
}
export function pathTo(G, R, k) { const out = []; for (let c = k; c >= 0; c = R.prev[c]) out.unshift(pos(G, c)); out[0] = R.from; return out; }
/** Per direction (72, every 5 deg), how many metres of the line of sight run inside the room's rectangle. */
export function ringCover(G, x, y, rect) {
 const out = new Float32Array(72), [x0, y0, x1, y1] = rect;
 for (let i = 0; i < 72; i++) {
  const a = i * 5 * D2R, dx = Math.cos(a), dy = Math.sin(a); let inside = 0;
  for (let s = .1; s < 12; s += .1) { const px = x + dx * s, py = y + dy * s, k = idx(G, px, py); if (k < 0 || G.tall[k]) break; if (px >= x0 && px <= x1 && py >= y0 && py <= y1) inside += .1; }
  out[i] = inside;
 }
 return out;
}
/** Mean metres of the room seen across the lens when centred on yaw a. */
export function coverScore(cr, a) { let s = 0; const c = Math.round(a / D2R / 5); for (let k = -6; k <= 6; k++) s += cr[((c + k) % 72 + 72) % 72]; return s / 13; }
/** The frame from (x,y) along each heading: the room in view (metres of sight line inside its rectangle), depth, the
 * zone's subject (focus) near the middle of the frame at a comfortable distance, and as little turning from the way in
 * (arr) as possible. Returns the best heading and its score. */
export function stopYaw(G, x, y, rect, focus, still, arr) {
 const rg = ringWith(G, x, y, still), cr = rect ? ringCover(G, x, y, rect) : null;
 let fd = 0, fa = 0;
 if (focus) {
  const dx = focus[0] - x, dy = focus[1] - y, d = Math.hypot(dx, dy); fa = Math.atan2(dy, dx);
  const seen = d < .2 || depth(G, x, y, fa, d + .5) >= d - .45;
  fd = seen ? Math.min(1, Math.max(0, (d - .9) / 1.1)) * Math.min(1, Math.max(0, (6.5 - d) / 2.5)) : 0;
 }
 let best = -1e9, yaw = arr ?? 0, view = 0;
 for (let i = 0; i < 72; i++) {
  const a = i * 5 * D2R, turn = arr == null ? 0 : Math.abs(angDiff(arr, a)); if (turn > 100 * D2R) continue;
  const v = viewScore(rg, a), off = Math.abs(angDiff(a, fa));
  const sc = (cr ? coverScore(cr, a) + .15 * v : .5 * v) + 1.6 * fd * Math.max(0, 1 - off / (38 * D2R)) - .9 * turn;
  if (sc > best) { best = sc; yaw = a; view = v; }
 }
 return { s: best, yaw, view };
}
/** Where to stop in a room: reachable, roomy, and showing the room and its subject well, seen the way the camera walks
 * in (a stop that needs a U-turn to face the room is worth little). With the room's rectangle the stop is looked for in
 * and around it (a doorway counts); without, near its centre. Returns the stop and the heading to hold there. */
export function chooseStop(G, R, zone, still, rect, focus) {
 let best = null;
 const cands = [];
 if (rect) {
  const m = .8, i0 = Math.max(0, Math.floor((rect[0] - m) / G.cell)), i1 = Math.min(G.W - 1, Math.floor((rect[2] + m) / G.cell));
  const j0 = Math.max(0, Math.floor((rect[1] - m) / G.cell)), j1 = Math.min(G.H - 1, Math.floor((rect[3] + m) / G.cell));
  for (let j = j0; j <= j1; j += 2) for (let i = i0; i <= i1; i += 2) cands.push(j * G.W + i);
 }
 for (const radius of rect ? [0] : [2.6, 4.5]) {
  if (!rect) { cands.length = 0; const i0 = Math.floor(zone[0] / G.cell), j0 = Math.floor(zone[1] / G.cell), r = Math.ceil(radius / G.cell);
   for (let dj = -r; dj <= r; dj += 2) for (let di = -r; di <= r; di += 2) { const i = i0 + di, j = j0 + dj; if (i < 0 || j < 0 || i >= G.W || j >= G.H || Math.hypot(di, dj) * G.cell > radius) continue; cands.push(j * G.W + i); } }
  for (const k of cands) {
   if (R.cost[k] >= INF) continue;
   const [x, y] = pos(G, k), dz = Math.hypot(x - zone[0], y - zone[1]), arr = arrival(G, R, k);
   const sy = stopYaw(G, x, y, rect, focus || zone, still, arr);
   const inside = rect && x > rect[0] + .15 && x < rect[2] - .15 && y > rect[1] + .15 && y < rect[3] - .15 ? .35 : 0;
   const s = rect
    ? Math.min(G.clear[k], .7) + .8 * Math.min(G.wall[k], 1) + inside + .7 * Math.min(sy.s, 6) + .2 * Math.min(sy.view, 6) - .12 * dz - .03 * R.cost[k] - .9 * Math.max(0, 1.6 - G.people[k])
    : 1.6 * Math.min(G.clear[k], 1) + .5 * Math.min(sy.s, 6) - .4 * dz - .9 * Math.max(0, 1.6 - G.people[k]);
   if (!best || s > best.s) best = { s, k, p: [x, y], arrive: arr, yaw: sy.yaw };
  }
  // in the room: inside its rectangle give or take a doorway, or (no rectangle) on the first ring round its point
  if (best) { best.inZone = rect ? best.p[0] > rect[0] - .6 && best.p[0] < rect[2] + .6 && best.p[1] > rect[1] - .6 && best.p[1] < rect[3] + .6 : radius < 3; break; }
 }
 return best;
}
/** Heading the camera arrives with at cell k: from the point about 1.2 m back along the way in. */
export function arrival(G, R, k) {
 let c = k, n = 0; while (n < 12 && R.prev[c] >= 0) { c = R.prev[c]; n++; }
 if (c === k) return null; const a = pos(G, k), b = pos(G, c); return Math.atan2(a[1] - b[1], a[0] - b[0]);
}
export function ringWith(G, x, y, still = []) {
 const r = ring(G, x, y);
 for (const p of still) {
  const d = Math.hypot(p.x - x, p.z - y); if (d > 2.4 || d < .05) continue;
  const b = Math.atan2(p.z - y, p.x - x) / D2R, half = Math.atan(.3 / d) / D2R + 4;
  for (let a = Math.ceil((b - half) / 5) * 5; a <= b + half; a += 5) { const i = ((Math.round(a / 5) % 72) + 72) % 72; r[i] = Math.min(r[i], d + (p.standing ? 0 : .5)); }
 }
 return r;
}

/** View depth (m, up to `max`) from (x,y) along yaw a, through the grid of things taller than the lens. */
export function depth(G, x, y, a, max = 12) {
 const dx = Math.cos(a), dy = Math.sin(a), st = .05;
 for (let s = .1; s < max; s += st) { const k = idx(G, x + dx * s, y + dy * s); if (k < 0 || G.tall[k]) return s; }
 return max;
}
/** 72 view depths (every 5 degrees) around a point. */
export function ring(G, x, y) { const r = new Float32Array(72); for (let i = 0; i < 72; i++) r[i] = depth(G, x, y, i * 5 * Math.PI / 180); return r; }
const D2R = Math.PI / 180;
const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
/** How much room the frame shows when centred on yaw a: mean depth across the lens (+/-30 deg), a wall in the middle is punished. */
export function viewScore(r, a) {
 let s = 0; const c = Math.round(a / D2R / 5);
 for (let k = -6; k <= 6; k++) s += Math.min(8, r[((c + k) % 72 + 72) % 72]);
 s /= 13; const mid = r[((c % 72) + 72) % 72];
 if (mid < 1.4) s -= (1.4 - mid) * 4;
 return s;
}
/** Heading closest to `want` that still looks into the room. */
export function bestYaw(r, want, span = 50) {
 const base = viewScore(r, want); if (base >= 3.2) return want;
 let best = want, bs = base;
 for (let d = -span; d <= span; d += 5) { const a = want + d * D2R, s = viewScore(r, a) - 2.2 * Math.abs(d * D2R); if (s > bs) { bs = s; best = a; } }
 return best;
}
/** Free arc to each side of `yaw` (deg) where the frame keeps showing the room; for the slow look around at a stop. */
export function lookArc(r, yaw, max = 70) {
 const ref = Math.max(2.2, .55 * viewScore(r, yaw)), side = sgn => { let L = 0; for (let d = 5; d <= max; d += 5) { if (viewScore(r, yaw + sgn * d * D2R) < ref) break; L = d; } return L; };
 return [side(1), side(-1)];
}
export { angDiff };
