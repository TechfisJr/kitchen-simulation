export const modelNodes=new Map<string,Set<string>>();
export function registerModelNodes(id:string,names:string[]){modelNodes.set(id,new Set(names));}
