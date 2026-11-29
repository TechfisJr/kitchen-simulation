import {useGame as game} from '/src/game/store.ts';
import {entities} from '/src/game/registry.ts';
import {findPath,isWalkable,segmentWalkable,setDoorBlocked,setFridgeOpen} from '/src/game/navigation.ts';
import {zones} from '/src/data/layout.ts';
export function interactions(){
 const initial=game.getState(),states=[...entities.values()].map(e=>[e,e.state.open]);const results=[];
 const check=(name,condition)=>{results.push({name,pass:!!condition});if(!condition)throw Error(name);};
 const finish=()=>{let i=0;while(game.getState().chefs.find(c=>c.id===game.getState().activeChef).path.length&&i++<6000)game.getState().tick(.05);return i;};
 const reset=()=>game.setState({activeChef:'chef-01',pending:null,faceTarget:null,selected:null,chefs:initial.chefs.map((c,i)=>({...c,position:i?[10.42,5.1]:[9.07,5.1],path:[],carrying:null})),tray:{position:[9.3,.03,5.35],heldBy:null}});
 try{
  reset();game.getState().toggleCarry();check('Grab nearby tray',game.getState().chefs[0].carrying==='prop_tray');
  game.getState().switchChef();game.getState().toggleCarry();check('Exclusive tray ownership',game.getState().chefs[1].carrying===null);
  game.getState().switchChef();game.getState().select('tb_se_5');game.getState().toggleCarry();check('Place queues approach',game.getState().pending?.kind==='place');finish();check('Carry from kitchen to south dining table',game.getState().tray.surface==='tb_se_5'&&!game.getState().tray.heldBy);
  game.getState().toggleCarry();check('Retrieve tray from table',game.getState().chefs[0].carrying==='prop_tray');game.getState().select(null);game.getState().toggleCarry();check('Floor placement persists',!game.getState().tray.heldBy&&game.getState().tray.position[1]===.03);
  reset();game.getState().select('k_counter_freezer');entities.get('k_counter_freezer').state.open=false;game.getState().toggleOpen();finish();check('Approach and open refrigerator',entities.get('k_counter_freezer').state.open);game.getState().toggleOpen();check('Close refrigerator',!entities.get('k_counter_freezer').state.open);
  reset();game.getState().moveTo([4.2,8.75]);game.getState().moveDirect(0,1,.016);check('Manual input cancels queued path',game.getState().chefs[0].path.length===0&&game.getState().pending===null);
  for(const zone of zones){reset();check('Route '+zone.id,game.getState().moveTo([...zone.point]));finish();const p=game.getState().chefs[0].position;check('Arrive '+zone.id,Math.hypot(p[0]-zone.point[0],p[1]-zone.point[1])<.05);}
  const door=entities.get('door_main');setDoorBlocked(door.source,true);check('Closed door blocks threshold',!isWalkable(door.source.x,door.source.y));setDoorBlocked(door.source,false);check('Open door restores threshold',isWalkable(door.source.x,door.source.y));
  check('Reject destination in equipment',findPath([9.07,5.1],[8.41,4.02]).length===0);
  check('Reject outside building',findPath([9.07,5.1],[20.5,17.95]).length===0);
  reset();const start=game.getState().chefs[0].position;for(let i=0;i<180;i++)game.getState().moveDirect(-1,0,.05,true);check('Running cannot cross equipment',isWalkable(...game.getState().chefs[0].position)&&game.getState().chefs[0].position[1]>4.1);
  return results;
 }finally{for(const[e,open]of states){e.state.open=open;if(e.type.startsWith('door_'))setDoorBlocked(e.source,!open);else if(e.capabilities.includes('openable'))setFridgeOpen(e.source,!!open);}game.setState({...initial,revision:game.getState().revision+1});}
}
