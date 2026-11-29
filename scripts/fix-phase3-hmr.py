from pathlib import Path
p=Path('src/interaction/engine.ts');s=p.read_text();s="import {modelNodes} from './models';\n"+s;s=s.replace("const modelNodes=new Map<string,Set<string>>();\nexport function registerModelNodes(id:string,names:string[]){modelNodes.set(id,new Set(names));}\n",'');p.write_text(s)
p=Path('src/world/ConfiguredObjects.tsx');s=p.read_text().replace("import {registerModelNodes} from '../interaction/engine';", "import {registerModelNodes} from '../interaction/models';");p.write_text(s)
