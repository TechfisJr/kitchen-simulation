export type Vec3=[number,number,number];
export type Value=string|number|boolean|null;
export interface StateField {type:'boolean'|'number'|'string'; default:Value; source:'runtime'|'configured'|'planned'; description:string}
export interface Anchor {id:string; position:Vec3; purpose:string}
export interface Component {id:string; name:string; type:string}
export interface ObjectDefinition {
 id:string; name:string; category:string; description:string;
 asset:{kind:'procedural'|'glb'; uri:string}; properties:Record<string,Value>;
 stateSchema:Record<string,StateField>; components:Component[]; capabilities:string[];
 knowledgeIds:string[]; sopIds:string[]; animationRefs:string[]; anchors:Anchor[]; actionIds:string[];
}
export interface ObjectInstance {
 id:string; definitionId:string; position:Vec3; rotation:Vec3; scale:Vec3; zone:string;
 sourcePlanId?:string; overrides:{name?:string;description?:string;properties?:Record<string,Value>};
}
export interface Knowledge {id:string; title:string; body:string; status:'draft'|'reviewed'; version:string; references:{title:string;url:string}[]}
export interface SOP {
 id:string;title:string;category:string;description:string;version:string;status:'draft'|'reviewed'|'archived';
 preconditions:string[];warnings:string[];outcomes:string[];
 steps:{id:string;instruction:string;condition?:string;actionId?:string;targetCapability?:string;validation?:{rule:string;expected:Value}}[];
 media:{kind:'image'|'video'|'document';title:string;url:string}[];
 definitionIds:string[];capabilityIds:string[];
}
export interface CapabilityDefinition {id:string;name:string;description:string}
export interface ActionDefinition {
 id:string;name:string;actorCapabilities:string[];targetCapabilities:string[];tools:string[];
 preconditions:string[];parameters:Record<string,Value>;effects:string[];animationRefs:string[];
 anchors:string[];status:'implemented'|'planned';processor:string|null;events:string[];
}
export interface ContentPack {version:2;definitions:ObjectDefinition[];instances:ObjectInstance[];knowledge:Knowledge[];sops:SOP[];capabilities:CapabilityDefinition[];actions:ActionDefinition[]}
export interface ResolvedObject {instance:ObjectInstance;definition:ObjectDefinition;name:string;description:string;properties:Record<string,Value>;states:Record<string,Value>}
