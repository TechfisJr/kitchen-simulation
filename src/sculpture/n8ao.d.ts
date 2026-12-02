// Minimal typing for the parts of n8ao used by the sculpture demo.
declare module 'n8ao' {
 import type {Camera,Scene} from 'three';
 import type {Pass} from 'postprocessing';
 export class N8AOPostPass extends Pass {
  constructor(scene:Scene,camera:Camera,width?:number,height?:number);
  configuration:Record<string,unknown>;
 }
}
