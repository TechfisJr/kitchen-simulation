// Shift simulation regression suite. Run in the Vite dev page console:
//   await (await import('/scripts/shift-checks.js?t='+Date.now())).shiftChecks()
// Uses the app's own module instance (window.__kitchen.shift) so navigation state is shared.
import {SPACE_MODE as SPACE_MODE_} from '/src/data/layout.ts';
// Chef aisle differs per space mode (drawing 4.46 m, widened 5.1 m).
const AISLE=SPACE_MODE_==='drawing'?4.46:5.1;
export async function shiftChecks({quick=false}={}){
  const s=window.__kitchen.shift;
  const results=[];const check=(name,pass,detail)=>results.push({name,pass:!!pass,detail});
  const script=[{t:300,type:'spill',at:[9.3,AISLE]},{t:420,type:'breakdown',station:'k_wok'},{t:480,type:'stockout',station:'k_counter_freezer'},{t:520,type:'rush'},{t:640,type:'spill',at:[16,7]},{t:700,type:'breakdown',station:'k_fryer'}];

  // 1 · Determinism: identical config + incidents ⇒ identical outcome.
  const a=s.summarize(s.runHeadless({...s.DEFAULT_CONFIG},script)),b=s.summarize(s.runHeadless({...s.DEFAULT_CONFIG},script));
  check('Deterministic replay',JSON.stringify(a)===JSON.stringify(b));

  // 2 · Matrix: every combination ends on its own, without stuck work and with sane invariants.
  const loads=quick?['peak']:['low','normal','peak'],servers=quick?[2]:[1,2,3],stewards=[true,false],policies=quick?['C']:['A','B','C'];
  let runs=0,slow=0;
  for(const load of loads)for(const sv of servers)for(const steward of stewards)for(const policy of policies){
    const cfg={...s.DEFAULT_CONFIG,load,servers:sv,steward,policy};const t0=performance.now();
    const w=s.runHeadless(cfg,script);const ms=performance.now()-t0;runs++;if(ms>6000)slow++;
    const tag=`${load}/${sv}PV/${steward?'rửa':'không rửa'}/${policy}`;
    const open=w.groups.filter(g=>!['gone','lost'].includes(g.state));
    const stuck=w.orders.filter(o=>!['served','hold'].includes(o.status));
    const natural=w.ended&&w.t<w.config.duration+2400-1;
    check(`Ends naturally · ${tag}`,natural&&!open.length&&!stuck.length,{t:Math.round(w.t),open:open.map(g=>g.state),stuck:stuck.map(o=>o.dish.name+':'+o.status).slice(0,5)});
    const neg=w.cleanPlates<0||w.dirtyPlates<0||Object.values(w.stations).some(st=>st.stock!==undefined&&st.stock<0);
    const strayLocks=Object.values(w.stations).filter(st=>st.lock&&!w.agents.find(x=>x.id===st.lock)?.task);
    const badTimes=w.orders.filter(o=>o.status==='served'&&(o.servedAt<o.created||(o.readyAt!==undefined&&o.readyAt>o.servedAt)));
    check(`Invariants · ${tag}`,!neg&&!strayLocks.length&&!badTimes.length,{clean:w.cleanPlates,dirty:w.dirtyPlates,locks:strayLocks.map(x=>x.id),badTimes:badTimes.length});
    const spills=w.incidents.filter(i=>i.type==='spill');
    check(`Incidents handled · ${tag}`,spills.every(i=>i.resolvedAt!==undefined)&&w.incidents.filter(i=>i.type==='breakdown').every(i=>i.resolvedAt!==undefined),w.incidents.map(i=>i.type+':'+(i.resolvedAt!==undefined)));
    const [hw,hh]=s.heatSize(),W=hw*s.HEAT_CELL,H=hh*s.HEAT_CELL;const inside=w.agents.filter(x=>!x.gone).every(x=>x.pos[0]>=0&&x.pos[1]>=0&&x.pos[0]<=W&&x.pos[1]<=H);
    check(`Agents inside floor · ${tag}`,inside);
  }
  check('Performance: each shift < 6 s headless',slow===0,{runs,slow});

  // 3 · Behaviour: more servers should not make guests wait longer to order (sanity of the model).
  if(!quick){const two=s.summarize(s.runHeadless({...s.DEFAULT_CONFIG,servers:2})),three=s.summarize(s.runHeadless({...s.DEFAULT_CONFIG,servers:3}));
    check('3 servers ≥ 2 servers on satisfaction',three.satisfaction>=two.satisfaction-1,{two:Math.round(two.satisfaction),three:Math.round(three.satisfaction)});}

  const failed=results.filter(r=>!r.pass);
  return {total:results.length,passed:results.length-failed.length,failed};
}
