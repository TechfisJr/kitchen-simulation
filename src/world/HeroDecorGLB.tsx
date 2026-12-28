import {Component,Suspense,useMemo,type ReactNode} from 'react';
import {useGLTF} from '@react-three/drei';
import * as T from 'three';
import {plan,expand} from '../data/layout';
import {REALISTIC,PALETTE} from '../data/themes';
import {useWallMode} from './realView';

/* =====================================================================
 * Studio-scanned CC0 ArchViz Hero GLBs (exported via blender_studio/export_solavita_glbs.py):
 *  - Real alpha-leaf botanical floor plants replacing procedural planter_divider urns
 *  - Tall sculpted Pachira trees in dark stoneware pots framing scenic glazed corners
 *  - Turned glazed ceramic vase, carved walnut bowl & sculpted throw pillows for the lounge
 * All pieces are non-pickable (`raycast = noop`) so navigation & gameplay stay untouched.
 * ===================================================================== */

const HERO_GLB={
 potted:'/assets/furniture/plant_potted_hero.glb',
 pachira:'/assets/furniture/plant_pachira_hero.glb',
 vase:'/assets/furniture/ceramic_vase_hero.glb',
 bowl:'/assets/furniture/wooden_bowl_hero.glb',
 pillows:'/assets/furniture/throw_pillows_hero.glb',
} as const;

function prepClone(scene:T.Object3D,pos:[number,number,number],rotY=0,scale=1){
 const c=scene.clone(true);
 c.position.set(...pos);
 c.rotation.set(0,rotY,0);
 c.scale.setScalar(scale);
 c.traverse(o=>{
  o.raycast=()=>{};
  if(o instanceof T.Mesh){
   o.castShadow=true;
   o.receiveShadow=true;
   // Ensure alpha-cutout botanical leaves write depth cleanly so curtains & skybox never paint over them!
   const mats=Array.isArray(o.material)?o.material:[o.material];
   for(const m of mats){
    if(m instanceof T.MeshStandardMaterial){
     const isAlphaLeaf=m.transparent||m.alphaTest>0||/pachira.*leaves/i.test(m.name);
     if(isAlphaLeaf){
      m.alphaTest=Math.max(m.alphaTest,.4);
      m.transparent=false;
      m.depthWrite=true;
      m.side=T.DoubleSide;
      if(/pachira.*leaves/i.test(m.name)){
       m.color.setRGB(1.35,1.45,1.25);
      }
      m.needsUpdate=true;
     }
    }
   }
  }
 });
 return c;
}

function HeroDecorInner(){
 const wallMode=useWallMode();
 const full=wallMode==='full';
 const potted=useGLTF(HERO_GLB.potted);
 const pachira=useGLTF(HERO_GLB.pachira);
 const vase=useGLTF(HERO_GLB.vase);
 const bowl=useGLTF(HERO_GLB.bowl);
 const pillows=useGLTF(HERO_GLB.pillows);

 const group=useMemo(()=>{
  const g=new T.Group();

  // Verified interior-safe floor plants (>= 0.82 m inside glazing & >= 0.78 m clear of every table/sofa/door!).
  // 2 sculptural terracotta floor plants anchored beside key FOH architectural columns
  const pottedSpots:[[number,number],number,number][]=[
   [expand(9.65,11.45),0.55,0.88],  // Anchored beside col_3b between Bar & Display Island
   [expand(14.25,14.35),2.15,0.88], // Anchored beside col_4a overlooking East Lounge glass (1.12 m from wall)
  ];
  for(const [pt,ry,sc] of pottedSpots){
   g.add(prepClone(potted.scene,[pt[0],0,pt[1]],ry,sc));
  }

  // 3 tall sculpted Pachira trees anchored cleanly INSIDE the room (zero curtain/glass penetration!)
  if(full){
   const corners:[[number,number],number,number][]=[
    [expand(20.68,2.45),0.65,0.95],  // North-East bay (0.82 m inside E04, 1.13 m from it_decor_ne, 1.09 m from col_hall_n2)
    [expand(18.65,10.65),1.85,0.95], // South-East dining corner beside col_5b (0.87 m inside E15, 1.40 m from tb_e3)
    [expand(6.80,17.35),-0.75,0.95], // South-West Sofa zone (0.98 m inside E26, 1.22 m from tb_sw_1 & col_3a)
   ];
   for(const [pt,ry,sc] of corners){
    g.add(prepClone(pachira.scene,[pt[0],0,pt[1]],ry,sc));
   }
  }

  // Upgrade the two lounge coffee tables with real turned ceramic vessel + carved walnut bowl
  const coffees=plan.items.filter(i=>i.catalogKey==='dining_table_2'&&i.style==='coffee');
  coffees.forEach((tb,idx)=>{
   const a=tb.rot*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
   const pt=(lx:number,lz:number):[number,number,number]=>[tb.x+lx*c-lz*s,.42,tb.y+lx*s+lz*c];
   if(idx===0){
    g.add(prepClone(vase.scene,pt(-.22,.02),.4,.95));
    g.add(prepClone(bowl.scene,pt(.18,.04),-.3,1.0));
   }else{
    g.add(prepClone(bowl.scene,pt(-.16,-.02),.8,.92));
    g.add(prepClone(vase.scene,pt(.20,.04),1.4,.85));
   }
  });

  // Add real cloth-sculpted throw pillows onto the lounge sofa
  // (Trúc keeps the sofa's own plain cushions: the printed chevrons belong to the warmer themes.)
  const sofa=plan.items.find(i=>i.catalogKey==='sofa_lounge');
  if(sofa&&PALETTE?.column!=='bamboo'){
   const a=sofa.rot*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
   const pt=(lx:number,lz:number):[number,number,number]=>[sofa.x+lx*c-lz*s,.43,sofa.y+lx*s+lz*c];
   g.add(prepClone(pillows.scene,pt(-.85,-.08),-a+.12,.85));
   g.add(prepClone(pillows.scene,pt(.75,-.08),-a-.18,.82));
  }

  return g;
 },[potted,pachira,vase,bowl,pillows,full]);

 return <primitive object={group}/>;
}

class HeroModelBoundary extends Component<{children:ReactNode},{failed:boolean}>{
 state={failed:false};
 static getDerivedStateFromError(){return {failed:true};}
 componentDidCatch(error:Error){console.warn('HeroDecorGLB skipped:',error.message);}
 render(){return this.state.failed?null:this.props.children;}
}

export function HeroDecorGLB(){
 if(!REALISTIC)return null;
 return <HeroModelBoundary><Suspense fallback={null}><HeroDecorInner/></Suspense></HeroModelBoundary>;
}

if(REALISTIC){
 for(const url of Object.values(HERO_GLB))useGLTF.preload(url);
}
