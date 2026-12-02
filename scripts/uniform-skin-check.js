/* Browser console regression: each accessory has normalized weights to real joints. */
(async()=>{
 const {GLTFLoader}=await import('/node_modules/three/examples/jsm/loaders/GLTFLoader.js');
 const rows=[];
 for(const role of ['server','server-nam','server-vy','steward']){
  const pair=[];
  for(const lod of ['near','far']){
   const g=await new GLTFLoader().loadAsync(`/assets/characters/service/${role}-${lod}.glb`);
   const meshes=[];let invalid=0,accessories=0;
   g.scene.traverse(o=>{if(!o.isSkinnedMesh)return;meshes.push(o);
    if(!/apron|badge|pocket|waistband/i.test(o.name))return;
    accessories++;const w=o.geometry.attributes.skinWeight,j=o.geometry.attributes.skinIndex;
    for(let i=0;i<w.count;i++){let sum=0;for(let k=0;k<4;k++){sum+=w.getComponent(i,k);if(w.getComponent(i,k)>0&&!o.skeleton.bones[j.getComponent(i,k)])invalid++;}if(Math.abs(sum-1)>.002)invalid++;}
   });
   rows.push({role,lod,accessories,invalid});pair.push(meshes);
  }
  rows.push({role,lodMatch:pair[0].every(m=>pair[1].some(f=>f.name===m.name&&f.material.name===m.material.name&&f.skeleton.bones.map(b=>b.name).join()===m.skeleton.bones.map(b=>b.name).join()))});
 }
 return rows;
})()
