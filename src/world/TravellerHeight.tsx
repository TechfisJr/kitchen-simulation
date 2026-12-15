import {useLayoutEffect,useRef,type ReactNode} from 'react';
import * as T from 'three';
import {useGame} from '../game/store';
import {climb} from '../travel/travel';

/** Lifts the character who is on a stair to the height of the tread. Characters place themselves at floor level
 * every frame, so the height is added just before their matrices are updated. Children: one root per character, in order. */
export function TravellerHeight({children}:{children:ReactNode}){
 const ref=useRef<T.Group>(null);
 useLayoutEffect(()=>{const g=ref.current!;
  g.updateMatrixWorld=function(force?:boolean){if(climb.y>0){const i=useGame.getState().chefs.findIndex(c=>c.id===climb.id),o=this.children[i];if(o)o.position.y=climb.y;}T.Object3D.prototype.updateMatrixWorld.call(this,force);};
 },[]);
 return <group ref={ref}>{children}</group>;
}
