from pathlib import Path
p=Path('src/interaction/engine.ts');s=p.read_text();old="const slots=new Set<string>();for(const[id,b]of Object.entries(d.bodies)){if(b.relation?.parent&&b.relation.slot){const key=b.relation.parent+':'+b.relation.slot;if(slots.has(key))errors.push('Duplicate slot '+id);slots.add(key);}}return errors;"
new="""const slots=new Set<string>();for(const[id,b]of Object.entries(d.bodies)){
 if(!b?.relation||!b.states)continue;const r=b.relation,o=resolveObject(id);if(o?.instance.sourcePlanId&&(r.kind!=='WorldPlaced'||r.parent||r.position.some((v,i)=>Math.abs(v-o.instance.position[i])>.001)||Math.abs(r.yaw-o.instance.rotation[1])>.001))errors.push('Authoritative floor transform changed '+id);
 if(r.kind==='WorldPlaced'&&r.parent)errors.push('World object has parent '+id);if(r.kind!=='WorldPlaced'&&!r.parent)errors.push('Missing relationship parent '+id);
 for(const key of ['open','powered','clean','marked'])if(typeof b.states[key]!=='boolean')errors.push('Invalid boolean state '+id+':'+key);if(typeof b.states.level!=='number'||!Number.isFinite(b.states.level)||b.states.level<0||b.states.level>9)errors.push('Invalid control '+id);
 if(r.kind==='HeldBy'&&(!profile(id)?.capabilities.includes('portable')||!['left','right','both'].includes(r.slot||'')||(profile(id)?.hands===2)!==(r.slot==='both')))errors.push('Invalid hand attachment '+id);
 if(r.parent&&r.slot){const key=r.parent+':'+r.slot;if(slots.has(key))errors.push('Duplicate slot '+id);slots.add(key);if(['OnSurface','InsideContainer'].includes(r.kind)&&!b.disposed){const slot=profile(r.parent)?.slots.find(s=>s.id===r.slot);if(!slot||slot.kind!==(r.kind==='OnSurface'?'surface':'storage')||r.position.some((v,i)=>Math.abs(v-(slot?.position[i]||0))>.001))errors.push('Invalid placement slot '+id);else if(!slot.accepts.some(c=>profile(id)?.capabilities.includes(c)))errors.push('Incompatible stored object '+id);}}
 if(r.kind==='InsideContainer'&&!r.slot)errors.push('Missing storage slot '+id);
 }return errors;"""
s=s.replace(old,new)
s += """
// Content Studio changes are additive; new compatible definitions receive reusable profiles.
useContent.subscribe((next,prev)=>{if(next.pack===prev.pack||!S().ready)return;const generated=seedConfig(next.pack);useSimulation.setState({config:{...S().config,profiles:{...generated.profiles,...S().config.profiles}},revision:S().revision+1});const seeded=seedBodies(),bodies={...S().bodies};for(const[id,b]of Object.entries(seeded))if(!bodies[id])bodies[id]=b;for(const id of Object.keys(bodies))if(!next.pack.instances.some(i=>i.id===id)){delete bodies[id];for(const j of S().jobs.filter(j=>!terminal(j.status)&&(j.target===id||j.secondary===id)))cancelJob(j.id);}useSimulation.setState({bodies});syncWorld();});
"""
p.write_text(s)
p=Path('src/interaction/config.ts');s=p.read_text().replace("const portable=k==='tray'", "const portable=d.capabilities.includes('grabbable')||d.properties.portable===true||k==='tray'");p.write_text(s)
p=Path('src/interaction/processors.ts');s=p.read_text();s=s.replace("registerProcessor('extension.label',{validate:()=>null,commit:j=>setState(j.target,'marked',true)});",'');s=s.replace("// Source-code extension, separate from all equipment implementations.\n",'');p.write_text(s)
Path('src/interaction/extensions.ts').write_text("import {registerProcessor,setState} from './engine';\n// Test C: one source module adds a processor without editing equipment or primitive processors.\nregisterProcessor('extension.label',{validate:()=>null,commit:j=>setState(j.target,'marked',true)});\n")
p=Path('src/ui/App.tsx');s=p.read_text().replace("import '../interaction/processors';", "import '../interaction/processors';\nimport '../interaction/extensions';");p.write_text(s)
