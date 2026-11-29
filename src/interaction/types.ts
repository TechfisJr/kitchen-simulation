import type {Vec3,Value} from '../content/schema';
export type RelationKind='WorldPlaced'|'OnSurface'|'InsideContainer'|'AttachedTo'|'HeldBy'|'StackedOn';
export interface Relation {kind:RelationKind;parent?:string;slot?:string;position:Vec3;yaw:number;}
export interface Body {relation:Relation;states:Record<string,Value>;disposed:boolean;}
export interface Slot {id:string;position:Vec3;size:Vec3;accepts:string[];kind:'surface'|'storage';}
export interface InteractionAnchor {id:string;position:Vec3;rotation:Vec3;kind:'stand'|'hand'|'look'|'control';component?:string;}
export interface Profile {capabilities:string[];weight:number;hands:1|2;capacity:number;slots:Slot[];anchors:InteractionAnchor[];actions:string[];parts:{mesh:string;axis:'x'|'y'|'z';closed:number;open:number;motion:'rotate'|'slide'}[];}
export interface Predicate {op:'stateEquals'|'hasCapability'|'heldByActor'|'exists';subject:'target'|'secondary'|'tool';key?:string;value?:Value;}
export interface Effect {processor:'setState';subject:'target'|'secondary'|'tool';key:string;value:Value;}
export interface ActionSpec {id:string;name:string;processor:string;duration:number;navigate:boolean;anchor:string;actorCapabilities:string[];targetCapabilities:string[];toolCapability?:string;equipmentCapability?:string;conditions:Predicate[];effects:Effect[];animation:{pose:string;speed:number;contact:number};failure:'continue'|'clear';}
export interface Step {action:string;target:string;secondary?:string;tool?:string;params?:Record<string,Value>;when?:Predicate[];failure:'stop'|'continue';retries:number;}
export interface Composite {id:string;name:string;conditions:Predicate[];steps:Step[];completion:Predicate[];}
export interface InteractionConfig {version:3;profiles:Record<string,Profile>;instances:Record<string,Partial<Profile>>;actions:ActionSpec[];composites:Composite[];}
export type Status='queued'|'validating'|'reserved'|'navigating'|'aligning'|'executing'|'completed'|'failed'|'cancelled';
export interface Request {action:string;actor:string;target:string;secondary?:string;tool?:string;params?:Record<string,Value>;id?:string;group?:string;}
export interface Job extends Request {id:string;status:Status;elapsed:number;total:number;started?:number;ended?:number;reason?:string;destination?:[number,number];before?:unknown;}
export interface ActionEvent {id:string;session:string;sequence:number;actor:string;action:string;job:string;target:string;tool?:string;secondary?:string;kind:string;status:Status;start?:number;end?:number;simulationTime:number;duration:number;position:Vec3;previous?:unknown;result?:unknown;reason?:string;validation:string[];}
