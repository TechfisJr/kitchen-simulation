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

/** Per-item overrides measured on the drawing (drawing metres, degrees).
 *  Also straightens scan-skewed dining rows and pulls window consoles cleanly inside the sheer curtain line. */
const OVERRIDES:Record<string,Partial<Patchable>>={
 // Fire stair 1: the JSON box runs into the void north of the core. On the drawing the
 // stair shaft spans x 0.30–3.55, y 0.72–2.68, with the half landing (0.75 m) on the west.
 // South edge held at y 2.55 so the half landing clears column col_1c (its corner sat 13 cm inside the flight).
 it_stairs_exit:{x:1.925,y:1.635,w:3.25,d:1.83,params:{landing:.75}},
 // w_03 stopped at the stair shaft: the JSON wall ran 0.5 m down through the flight (z-fighting with the treads).
 w_03:{y:2.83,w:.34},
 // Clear wall / column contacts that pierced each other (found by the overlap scan).
 it_wc_lavabo_2:{y:15.70},
 k_bin_90:{x:13.66},
 // Lounge group eased 6 cm forward: the sofa back ran into column col_4a and the curved booth's backrest.
 it_lounge_sofa:{x:11.96,y:15.01},
 tb_lounge_1:{x:12.12,y:13.93},
 tb_lounge_2:{x:10.83,y:15.05},
 // Men's double vanity: taps on the north side, mirror on north wall; fit width cleanly inside the 0.88 m niche (col_wc_pier 4.33 .. w_29 5.21).
 it_wc_lavabo_vip:{x:4.77,w:.86,rot:0},
 // Extend east WC wall w_29 south to the perimeter glazing (y=11.90..18.30 per CAD blueprint) so Women's WC is fully enclosed.
 w_29:{y:15.10,w:6.40},
 // Seat Women's toilet cistern flush against the inner face of w_29 (x=5.21) with zero poke-through into dining room.
 it_wc_toilet_women:{x:4.80},
 // Straighten the 5-table central banquet row (was staggered y=8.13..8.34 across 0.80 m touching tables).
 tb_comm_1:{x:10.90,y:8.22,rot:0},
 tb_comm_2:{x:11.70,y:8.22,rot:0},
 tb_comm_3:{x:12.50,y:8.22,rot:0},
 tb_comm_4:{x:13.30,y:8.22,rot:0},
 tb_comm_5:{x:14.10,y:8.22,rot:0},
 // Straighten the 3-table East window row cleanly inside the sheer-curtain clearance (was x=20.27..19.97).
 tb_e1:{x:19.85,y:5.45,rot:0},
 tb_e2:{x:19.85,y:7.80,rot:0},
 tb_e3:{x:19.85,y:10.15,rot:0},
 // Align the 2 diamond 45-degree dining tables onto one crisp vertical axis (was x=17.34 vs 16.93).
 tb_diag_n:{x:17.15,y:5.75,rot:45},
 tb_diag_s:{x:17.15,y:8.55,rot:45},
 // Pull North banquette & its 2 paired tables clear of the North sheer curtain and align perfectly level.
 it_banquette_n:{x:16.02,y:2.04,rot:0},
 tb_banq_1:{x:14.95,y:2.86,rot:0},
 tb_banq_2:{x:17.05,y:2.86,rot:0},
 // Level West Sofa tables & South-West window tables cleanly.
 tb_sofa_w1:{x:6.27,y:12.92,rot:0},
 tb_sofa_w2:{x:8.45,y:12.92,rot:0},
 tb_sw_1:{x:6.05,y:16.52,rot:0},
 tb_sw_2:{x:8.50,y:16.52,rot:0},
 // Pull NE decor console cleanly inside the East-bay sheer curtain; seat lobby hall console flush against w_37.
 it_decor_ne:{x:21.52,y:2.60,rot:90},
 it_hall_decor:{x:3.54,y:11.88,w:.78,rot:180},
};

/** Legacy v10.14 planters that fall inside the v11.14 WC stall / corridor wall in realistic mode. */
const REMOVED_IN_REALISTIC=new Set(['it_planter_vip_1','it_planter_vip_2','it_planter_decor']);

export function realisticItems<T extends Patchable>(items:T[]):T[]{
 return items.filter(it=>!REMOVED_IN_REALISTIC.has(it.id)).map(it=>{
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
