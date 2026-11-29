from pathlib import Path
p=Path('src/ui/InteractionUI.tsx');s=p.read_text().replace('<h2>Action Timeline</h2><button', '<h2>Action Timeline</h2><button onClick={()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(events,null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download="solavita-action-timeline.json";a.click();URL.revokeObjectURL(url);}}>Xuất JSON</button><button');p.write_text(s)
p=Path('src/interaction/engine.ts');s=p.read_text();s += "\nwindow.addEventListener('pagehide',()=>{if(S().ready)persistWorld();});\n";p.write_text(s)
