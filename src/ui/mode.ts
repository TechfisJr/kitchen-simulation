import {create} from 'zustand';
import {useContent} from '../content/store';
import {useGame} from '../game/store';
import {useShift} from '../service/sim';

/** Top-level workspace: the whole building, explore the floor, run an operational shift, or edit content. */
export type View='building'|'explore'|'shift'|'studio';
interface ViewState{view:View;setView:(v:View)=>void}
export const useView=create<ViewState>((set,get)=>({view:new URLSearchParams(location.search).get('view')==='building'?'building':'explore',
 setView:view=>{
  if(view===get().view)return;
  if(get().view==='shift')useShift.getState().stop();
  useContent.getState().setMode(view==='studio'?'studio':'play');
  const g=useGame.getState();g.cancel();g.select(null);
  if(view==='shift'){g.overview();}
  set({view});
 }}));
// Keep the view in sync when legacy Studio buttons switch content mode directly.
useContent.subscribe((s,prev)=>{
 if(s.mode===prev.mode)return;const v=useView.getState().view;
 if(s.mode==='play'&&v==='studio')useView.setState({view:'explore'});
 if(s.mode==='studio'&&v!=='studio'){if(v==='shift')useShift.getState().stop();useView.setState({view:'studio'});}
});
