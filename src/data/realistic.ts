/* =====================================================================
 * Realistic floor (both realistic themes) — corrections of the v11.14 plan against
 * the CAD drawing (public/refs/floor3-v11.14.png). Applied to plan items and the room
 * outline at load, in drawing coordinates, before the space expansion and variants.
 * The source JSON is never modified; the original theme never calls this.
 * ===================================================================== */

/** Finished floor to ceiling, metres. */
export const CEILING_HEIGHT=3.2;
/** Door head height; a lintel wall closes the opening above it to the ceiling. */
export const DOOR_HEAD=2.2;

interface Patchable{id:string;catalogKey:string;x:number;y:number;w:number;d:number;h:number;rot:number;params?:Record<string,unknown>}

/** Per-item overrides measured on the drawing (drawing metres, degrees). */
const OVERRIDES:Record<string,Partial<Patchable>>={
 // Fire stair 1: the JSON box runs into the void north of the core. On the drawing the
 // stair shaft spans x 0.30–3.55, y 0.72–2.68, with the half landing (0.75 m) on the west.
 it_stairs_exit:{x:1.925,y:1.70,w:3.25,d:1.96,params:{landing:.75}},
 // Men's double vanity: taps on the north side, users stand south of it, so the mirror
 // belongs on the north wall (the JSON turned it 180°).
 it_wc_lavabo_vip:{rot:0},
};

export function realisticItems<T extends Patchable>(items:T[]):T[]{
 return items.map(it=>{
  let out=it;
  // Partitions run full height to the ceiling (the JSON stops them at 3.00 m).
  if(it.catalogKey==='partition_wall'||it.catalogKey==='column_square')out={...out,h:CEILING_HEIGHT};
  // Both fire stairs: U-shaped, two flights of 10 risers (20 × 160 mm = 3.20 m).
  if(it.catalogKey==='staircase_fire_exit')out={...out,h:CEILING_HEIGHT,params:{...out.params,risers:20,flights:2}};
  const o=OVERRIDES[it.id];if(o)out={...out,...o,params:{...out.params,...o.params}};
  return out;
 });
}

/** Room outline: the JSON clips the north-east glazed bay that holds the decor console
 * (drawing: east glazing at x ≈ 22.0 from y 1.82 to 3.42, south return to the pier at x 21.15). */
export function realisticWalls(walls:[number,number][]):[number,number][]{
 const out:[number,number][]=[];
 for(const p of walls){
  if(p[0]===21.32&&p[1]===1.65){out.push([22.05,1.82],[22.0,3.42],[21.15,3.36]);continue;}
  if((p[0]===21.25&&p[1]===2.05)||(p[0]===21.15&&p[1]===2.95))continue;
  out.push(p);
 }
 return out;
}
