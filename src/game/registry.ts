import {setDoorBlocked} from './navigation';
import type { PlanItem } from '../data/layout';

export type Capability = 'openable' | 'grabbable' | 'placeable' | 'approachable' | 'selectable';
export interface EntityDefinition {
  id: string; type: string; source: PlanItem;
  capabilities: Capability[];
  interactionAnchor: [number, number];
  state: { open?: boolean; heldBy?: string | null };
}

const portableTypes = new Set(['tray', 'pan', 'board']);
const openableTypes = new Set(['counter_chiller_1door', 'counter_chiller_1d2dr', 'counter_freezer_1door', 'chiller_2_door', 'door_single', 'door_double']);
export const entities = new Map<string, EntityDefinition>();

export function registerPlanItems(items: PlanItem[]) {
  for (const item of items) {
    const a = item.rot * Math.PI / 180;
    const offset = item.d / 2 + 0.4;
    const canApproach = !['exhaust_hood','heating_lamp_ceiling','partition_wall','floor_drain','column_square'].includes(item.catalogKey);
    if(item.catalogKey.startsWith('door_'))setDoorBlocked(item,false);
    entities.set(item.id, {
      id: item.id, type: item.catalogKey, source: item,
      capabilities: ['selectable', ...(canApproach ? ['approachable' as const] : []), ...(openableTypes.has(item.catalogKey) ? ['openable' as const] : []), ...(portableTypes.has(item.catalogKey) ? ['grabbable' as const, 'placeable' as const] : [])],
      interactionAnchor: [item.x - Math.sin(a) * offset, item.y + Math.cos(a) * offset],
      state: { open: item.catalogKey.startsWith('door_'), heldBy: null }
    });
  }
}

export type GameEvent = { id:string; time: string; kind: string; actor: string; target?: string; detail?: Record<string, unknown> };
export const eventLog: GameEvent[] = [];
export function logEvent(kind: string, actor: string, target?: string, detail?: Record<string, unknown>) {
  eventLog.push({ id:crypto.randomUUID(), time: new Date().toISOString(), kind, actor, target, detail });
  if (eventLog.length > 200) eventLog.shift();
}

let runtimePolicy:(kind:string,id:string)=>boolean=()=>true;
export const setRuntimePolicy=(policy:typeof runtimePolicy)=>{runtimePolicy=policy;};
export const canPerform=(kind:string,id:string)=>runtimePolicy(kind,id);
