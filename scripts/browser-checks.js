import {useGame as game} from '/src/game/store.ts';
import {entities} from '/src/game/registry.ts';
import * as nav from '/src/game/navigation.ts';
// Run in the Vite browser console:
// await (await import('/scripts/browser-checks.js')).runChecks()
export async function runChecks() {
  const initial = game.getState();
  const target = entities.get('k_counter_freezer');
  const wasOpen = target.state.open;
  const checks = {};
  const check = (name, value) => { checks[name] = Boolean(value); if(!value) throw new Error(name); };
  try {
    game.setState({activeChef:'chef-01',chefs:initial.chefs.map((c,i)=>({...c,position:i?[10.42,5.1]:[9.07,5.1],path:[],carrying:null})),tray:{position:[9.3,.08,5.35],heldBy:null}});
    game.getState().toggleCarry();check('nearby grab',game.getState().tray.heldBy==='chef-01');
    game.getState().switchChef();game.getState().toggleCarry();check('exclusive ownership',game.getState().chefs[1].carrying===null);
    game.getState().switchChef();game.getState().toggleCarry();check('persistent placement',game.getState().tray.heldBy===null&&game.getState().tray.position[0]===9.07);
    game.getState().select(target.id);target.state.open=false;
    game.setState({chefs:game.getState().chefs.map(c=>c.id==='chef-01'?{...c,position:[10.5,5.4]}:c)});
    game.getState().toggleOpen();check('remote action rejected',!target.state.open);
    game.setState({chefs:game.getState().chefs.map(c=>c.id==='chef-01'?{...c,position:[9.07,5.1]}:c)});
    game.getState().approach();check('anchor path',game.getState().chefs[0].path.length>0);
    for(let i=0;i<300;i++)game.getState().tick(.016);
    game.getState().toggleOpen();check('open at anchor',target.state.open);
    game.getState().toggleOpen();check('close at anchor',!target.state.open);
    check('blocked goal rejected',nav.findPath([9.07,5.1],[8.5,6.22]).length===0);
    let segments=0;
    for(let x=7.3;x<11.3;x+=.2)for(let y=2.7;y<6;y+=.2){
      let previous=[9.07,5.1];
      for(const point of nav.findPath(previous,[x,y])){
        if(!nav.segmentWalkable(previous,point))throw new Error('unsafe path segment');
        previous=point;segments++;
      }
    }
    checks.safeSegments=segments;
    return checks;
  } finally {target.state.open=wasOpen;game.setState({...initial,revision:game.getState().revision+1});}
}

