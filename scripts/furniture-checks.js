// Run against the live stores: furnitureChecks(debug, runAction, navigation).
import {SPACE_MODE as SPACE_MODE_} from '/src/data/layout.ts';
// Chef aisle differs per space mode (drawing 4.46 m, widened 5.1 m).
const AISLE=SPACE_MODE_==='drawing'?4.46:5.1;
export function furnitureChecks(e, run, nav) {
 const g=e.useGame, checks=[], assert=(name,pass,detail)=>checks.push({name,pass:!!pass,detail});
 const saved={bodies:structuredClone(e.useSimulation.getState().bodies),chefs:structuredClone(g.getState().chefs),world:localStorage.getItem(e.WORLD_KEY)};
 const chair='tb_diag_1-chair-0',table='tb_diag_1',cart='service_trolley';
 const position=(x,z)=>g.setState({activeChef:'chef-01',chefs:g.getState().chefs.map((c,i)=>({...c,position:i?[10.42,AISLE]:[x,z],path:[],seatedAt:undefined,seatReturnPosition:undefined}))});
 const reset=()=>{e.cancelActor('chef-01');e.cancelActor('chef-02');e.resetWorld();e.useSimulation.setState({jobs:[],reservations:{},paused:{}});position(9.07,4.47);};
 try{
 reset();let r=run('sit',chair);assert('Sit on selected chair',r.status==='completed'&&g.getState().chefs[0].seatedAt===chair,r);
 const p=[...g.getState().chefs[0].position];g.getState().moveDirect(1,0,.1);assert('Seated actor cannot walk',p.every((v,i)=>v===g.getState().chefs[0].position[i])&&!g.getState().moveTo([15.5,4.35]));
 g.setState({activeChef:'chef-02'});assert('Occupied chair rejects another actor',run('sit',chair).status==='failed');assert('Occupied chair cannot be moved',run('pull',chair).status==='failed');g.setState({activeChef:'chef-01'});
 r=run('stand',chair);assert('Stand returns to walkable space',r.status==='completed'&&!g.getState().chefs[0].seatedAt&&nav.isWalkable(...g.getState().chefs[0].position),r);
 let before=e.transform(chair).position; r=run('pull',chair);let after=e.transform(chair).position;assert('Pull chair exactly 20 cm',r.status==='completed'&&Math.abs(Math.hypot(after[0]-before[0],after[2]-before[2])-.2)<1e-6,r);
 r=run('push',chair);assert('Push chair back',r.status==='completed'&&Math.hypot(e.transform(chair).position[0]-before[0],e.transform(chair).position[2]-before[2])<1e-6,r);
 e.setRelation('sim_plate',{kind:'HeldBy',parent:'chef-01',slot:'right',position:[-.27,0,.34],yaw:0});assert('Hands occupied blocks sitting',run('sit',chair).status==='failed');assert('Hands occupied blocks moving furniture',run('pull',chair).status==='failed');
 reset();r=run('pull',table);assert('Table moves with collision checks',r.status==='completed',r);
 reset();position(12.5,10.85);assert('Trolley starts clear of furniture',nav.canPlaceFurniture({id:cart,x:12.5,y:10,w:.75,d:.45,h:.9,a:0}));
 r=run('pull',cart);assert('Pull trolley',r.status==='completed',r);r=run('push',cart);assert('Push trolley',r.status==='completed',r);
 e.setRelation('sim_plate',{kind:'HeldBy',parent:'chef-01',slot:'right',position:[-.27,0,.34],yaw:0});r=run('place',cart,'sim_plate');assert('Place object on trolley',r.status==='completed',r);before=e.transform('sim_plate').position;r=run('pull',cart);after=e.transform('sim_plate').position;assert('Trolley carries its contents',r.status==='completed'&&e.body('sim_plate').relation.parent===cart&&Math.abs(Math.hypot(after[0]-before[0],after[2]-before[2])-.2)<1e-6,r);
 const pose=e.transform(cart);assert('Moved collider follows trolley',!nav.isWalkable(pose.position[0],pose.position[2]));
 e.setState('sim_plate','powered',true);assert('Powered cargo blocks furniture movement',run('pull',cart).status==='failed');e.setState('sim_plate','powered',false);
 r=run('clean',cart);assert('Clean changes actual state',r.status==='completed'&&e.body(cart).states.clean===true,r);
 const actor=g.getState().chefs[0],t=e.transform(cart),dx=t.position[0]-actor.position[0],dz=t.position[2]-actor.position[1],l=Math.hypot(dx,dz);g.setState({chefs:g.getState().chefs.map((c,i)=>i?{...c,position:[t.position[0]+dx/l*.4,t.position[2]+dz/l*.4]}:c)});before=JSON.stringify(e.body(cart));r=run('push',cart);assert('Collision rejection leaves furniture unchanged',r.status==='failed'&&JSON.stringify(e.body(cart))===before,r);
 assert('Moved world validates',e.validateWorld({version:3,bodies:e.useSimulation.getState().bodies}).length===0);assert('No leaked reservations',Object.keys(e.useSimulation.getState().reservations).length===0);
 }catch(error){assert('Unexpected exception',false,String(error.stack||error));}
 finally{e.cancelActor('chef-01');e.cancelActor('chef-02');e.useSimulation.setState({bodies:saved.bodies,jobs:[],reservations:{},paused:{}});g.setState({chefs:saved.chefs,activeChef:'chef-01'});e.syncWorld();if(saved.world)localStorage.setItem(e.WORLD_KEY,saved.world);else localStorage.removeItem(e.WORLD_KEY);}
 return {checks,passed:checks.filter(c=>c.pass).length,total:checks.length};
}
