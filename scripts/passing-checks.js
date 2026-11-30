// Browser QA: run synchronously against window.__kitchen; restores the user's state.
import {SPACE_MODE as SPACE_MODE_} from '/src/data/layout.ts';
// Chef aisle differs per space mode (drawing 4.46 m, widened 5.1 m).
const AISLE=SPACE_MODE_==='drawing'?4.46:5.1;
(()=>{
 const {game:g,nav:n}=window.__kitchen,saved={...g.getState(),chefs:structuredClone(g.getState().chefs)},results=[];
 const cases=[
  {name:'pass right',a:[9,AISLE],b:[10,AISLE],goal:[11.2,AISLE]},
  {name:'pass left',a:[10,AISLE],b:[9,AISLE],goal:[7.5,AISLE]},
  {name:'recover close spacing',a:[9,AISLE],b:[9.44,AISLE],goal:[8,AISLE]},
  {name:'occupied destination',a:[9,AISLE],b:[10,AISLE],goal:[10,AISLE]},
  {name:'head-on paths',a:[9,AISLE],b:[10,AISLE],goal:[11.2,AISLE],opposite:true},
 ];
 try{
  for(const t of cases){
   g.getState().cancel();g.setState({activeChef:'chef-01',pending:null,faceTarget:null,chefs:saved.chefs.map((c,i)=>({...c,position:i?t.b:t.a,path:[],speed:0,seatedAt:undefined}))});
   const accepted=g.getState().moveTo(t.goal),startMessage=g.getState().message;
   if(t.opposite){g.getState().cancel();g.setState({chefs:g.getState().chefs.map((c,i)=>({...c,path:i?[[8,AISLE]]:[t.goal]}))});}
   let minimum=Infinity,geometryClear=true,frames=0;
   for(;frames<1400;frames++){
    g.getState().tick(.05);const [a,b]=g.getState().chefs;
    minimum=Math.min(minimum,Math.hypot(a.position[0]-b.position[0],a.position[1]-b.position[1]));
    geometryClear&&=g.getState().chefs.every(c=>n.clearAt(...c.position,n.BODY_RADIUS-n.STEP_TOLERANCE));
    if(Math.hypot(a.position[0]-t.goal[0],a.position[1]-t.goal[1])<.03)break;
   }
   const expectedMinimum=Math.min(.46,Math.hypot(t.a[0]-t.b[0],t.a[1]-t.b[1]));
   results.push({name:t.name,accepted,startMessage,frames,minimum,geometryClear,pass:accepted&&frames<1400&&geometryClear&&minimum>=expectedMinimum-1e-6});
  }
  g.getState().cancel();g.setState({chefs:saved.chefs.map((c,i)=>({...c,position:i?[10,AISLE]:[9,AISLE],path:[],speed:0}))});
  const intoPerson=n.stepWalkable([9,AISLE],[9.02,AISLE],[[9.44,AISLE]]),away=n.stepWalkable([9,AISLE],[8.98,AISLE],[[9.44,AISLE]]);
  results.push({name:'separation only, never deeper overlap',pass:!intoPerson&&away});
  results.push({name:'solid obstacle remains blocked',pass:!g.getState().moveTo([9,4.46])});
  return results;
 }finally{g.getState().cancel();g.setState(saved);}
})()
