/* =====================================================================
 * Realistic floor (both realistic themes) — corrections of the v11.14 plan against
 * the CAD drawing (public/refs/floor3-v11.14.png). Applied to plan items at load,
 * in drawing coordinates, before the space expansion and layout variants.
 * The source JSON is never modified; the original theme never calls this.
 * ===================================================================== */

/** Finished floor to ceiling, metres. */
export const CEILING_HEIGHT=3.2;
/** Door head height; a lintel wall closes the opening above it to the ceiling. */
export const DOOR_HEAD=2.2;

interface Patchable{id:string;catalogKey:string;x:number;y:number;h:number;params?:Record<string,unknown>}

/** Per-item overrides (drawing metres). */
const MOVES:Record<string,{x:number;y:number}>={
 // The JSON room outline clips the north-east glazed bay, which left this console
 // outside the glass. Pull it inside, its flat back against the glazing.
 it_decor_ne:{x:20.93,y:2.6},
};

export function realisticItems<T extends Patchable>(items:T[]):T[]{
 return items.map(it=>{
  let out=it;
  // Partitions run full height to the ceiling (the JSON stops them at 3.00 m).
  if(it.catalogKey==='partition_wall'||it.catalogKey==='column_square')out={...out,h:CEILING_HEIGHT};
  // Both fire stairs: U-shaped, two flights of 10 risers (20 × 160 mm = 3.20 m).
  if(it.catalogKey==='staircase_fire_exit')out={...out,h:CEILING_HEIGHT,params:{...out.params,risers:20,flights:2}};
  const m=MOVES[it.id];if(m)out={...out,x:m.x,y:m.y};
  return out;
 });
}
