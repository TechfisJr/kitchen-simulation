from pathlib import Path
p=Path('src/interaction/engine.ts');s=p.read_text().replace("states:{open:!!entities.get(i.id)?.state.open", "states:{open:i.definitionId.startsWith('door_')");p.write_text(s)
