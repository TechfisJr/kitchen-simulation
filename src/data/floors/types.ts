import type {ThemeId} from '../themes';

/* =====================================================================
 * What a floor of the building is made of. Add a floor = one file in this folder
 * (plan data + FloorDef) and one line in ../building.ts; nothing else is floor-specific
 * unless the floor wants its own decoration component.
 * All coordinates are drawing metres in ONE shared building frame (the axes of floor 3),
 * so floors stack exactly; scripts/plan-tools/register_floor.py puts a new drawing in it.
 * ===================================================================== */

export type FloorKind='kitchen'|'oak'|'terrazzo'|'walnut'|'wc';
type Rect=[number,number,number,number];
export interface ExtraItem{id:string;catalogKey:string;name:string;x:number;y:number;w:number;d:number;h:number;rot:number;fixed:boolean;mep:Record<string,unknown>}
export interface PlanVersion{
 id:string;
 /** Short label for chips, e.g. "Bản 11.14". */
 short:string;
 label:string;
 date:string;
 source:string;
 /** Capacity written on the drawing (for comparison with the seats counted from the data). */
 drawingCapacity:string;
 summary:string[];
 data:unknown;
 reference:{url:string;title:string};
 /** Items not in the JSON (read from the PDF separately). */
 extras:ExtraItem[];
 zones:{id:string;name:string;point:[number,number];view:[number,number];rect?:[number,number,number,number]}[];
 zoneAt:(x:number,y:number)=>string;
 floors:{kind:FloorKind;rect:Rect}[];
 /** Widened-aisle strips; only defined where they have been checked against this revision. */
 strips:{x:{at:number;add:number}[];y:{at:number;add:number}[]}|null;
}

type P2=[number,number];
/** Kind of a room-outline edge (plan JSON room.edges): solid wall, glazing, or the main entrance. */
/** 'parapet' = low wall with a glass rail round an open roof. */
export type EdgeKind='solid'|'glazed'|'door'|'parapet';
/** 'walnut' = dark walnut planks of the hotel rooms, 'runner' = royal-blue cut-pile corridor carpet (sample photos). */
export type FinishKind='marble'|'portoro'|'carpet'|'herringbone'|'plank'|'terrazzo'|'walnut'|'runner'|'epoxy'|'quarry';
/** Data-driven interior of a floor drawn by world/FloorShell.tsx. */
export interface FloorDecor{
 /** Finish of the whole floor, then polygons laid over it (later ones on top). */
 base:FinishKind;
 finishes:{id:string;kind:FinishKind;poly:P2[];border?:boolean}[];
 /** Recessed ceiling trays with a dark timber trim and a warm cove light. */
 trays:{shape:'rect'|'round';x:number;y:number;w:number;d:number;rot?:number}[];
 /** Framed paintings with a picture light. rot as for plan items (0 faces south). `art` = photo.ts painting. */
 paintings:{id:string;art:'landscape'|'pine_gold'|'art_pine';x:number;y:number;rot:number;w:number;h:number;cy?:number}[];
 /** Feature walls clad in stone: centre of the face, width, height. */
 cladding:{x:number;y:number;rot:number;w:number}[];
 plants:{kind:'potted'|'pachira';x:number;y:number;scale:number;rot?:number;/** planter the tree grows in (inner w, d, plan rot): planted over with ground cover */bed?:[number,number,number]}[];
 /** Pendant lamps over tables; chandelier over the flower table. */
 pendants:P2[];
 chandelier?:{x:number;y:number;r:number};
 medallion?:{x:number;y:number;r:number};
 rugs:{x:number;y:number;w:number;d:number;rot:number}[];
 /** Curtains on glazed edges, by outline edge index. */
 curtains:number[];
 /** Open to the sky (roof garden): no ceiling. */
 open?:boolean;
 /** Outdoor terraces and balconies outside the outline: paved slab with a glass balustrade. */
 decks?:{poly:P2[];kind:FinishKind}[];
 /** Outside the main entrance: terrace, steps down to the street, planters, platform lift. */
 exterior?:{street:number;terrace:P2[];steps:{x0:number;x1:number;y0:number;y1:number;risers:number};planters:{x:number;y:number;w:number;d:number;rot?:number}[];column?:[number,number,number,number];lift?:{x:number;y:number;w:number;d:number}};
}
export interface FloorStart{name:string;role:string;position:P2;yaw:number}
export interface FloorDef{
 id:string;
 /** Storey number written on the drawings (basement -1, roof 13). */
 number:number;
 /** Short label when it is not the number (B1 basement, R roof). */
 tag?:string;
 name:string;purpose:string;
 /** Identity colour: floor switcher, minimap, building view. */
 accent:string;
 /** Height from this finished floor to the next one (m). 20 risers x 180 mm on the drawings. */
 storey:number;
 /** Drawing revisions, newest first. Empty = no drawing yet (shown as an empty storey). */
 versions:PlanVersion[];
 themes:ThemeId[];
 /** Realistic theme the floor opens in when nothing was chosen yet (the first theme otherwise). */
 defaultTheme?:ThemeId;
 /** Where the two characters and the tray start. */
 starts:FloorStart[];tray:[number,number,number];
 /** The shift simulation is written for the kitchen and restaurant of floor 3. */
 shift:boolean;
 /** Walls lined with stone (washrooms), by plan item id. */
 stoneWalls:string[];
 /** Utility rooms get plain painted walls. */
 plainAt?:(x:number,y:number)=>boolean;
 /** Corrections of a revision's raw plan data, for the building view (floor 3: realistic.ts). */
 refine?:(version:string,data:any)=>any;
 /** Which outline edges are glazed, for plans without room.edges (building view). */
 glazedEdge?:(a:P2,b:P2)=>boolean;
 /** Warm fill lights of the guest areas and neutral ones of the service areas. */
 fills:P2[];serviceLights:P2[];
 /** Stairs entered from the side or through a door: where a person waits, and the points from there to the first tread. */
 stairAccess?:Record<string,{stand:P2;via:P2[]}>;
 /** Interior drawn by FloorShell; floor 3 keeps its own components instead. */
 decor?:FloorDecor;
}
