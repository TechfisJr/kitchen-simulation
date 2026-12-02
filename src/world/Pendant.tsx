import {useMemo} from 'react';
import * as T from 'three';
import {CEILING_HEIGHT} from '../data/realistic';
import * as kit from './themeKit';

/* =====================================================================
 * Dining pendant: spun-brass dome with a rolled lip, warm-white reflector
 * inside, opal diffuser and bulb that glow, cloth cord and ceiling canopy.
 * Geometry is turned once and shared by every pendant.
 * ===================================================================== */

const R=.2,H=.2,SEG=64;
const lathe=(pts:number[][],seg=SEG)=>new T.LatheGeometry(pts.map(([x,y])=>new T.Vector2(x,y)),seg);
const GEO={
 // Outer skin from the rolled lip up to the neck.
 dome:lathe([[R-.004,-.004],[R+.004,0],[R+.002,.012],[R*.97,H*.28],[R*.8,H*.62],[R*.45,H*.9],[R*.16,H],[.022,H+.004],[0,H+.004]]),
 // Inner reflector (reverse order so it faces inward/down).
 inner:lathe([[0,H-.008],[R*.15,H-.008],[R*.43,H*.86],[R*.77,H*.58],[R*.95,H*.25],[R-.004,.006]]),
 diffuser:new T.CircleGeometry(R*.84,SEG).rotateX(Math.PI/2),
 bulb:new T.SphereGeometry(.045,24,16).scale(1,1.25,1),
 neck:lathe([[.026,0],[.028,.01],[.024,.05],[.012,.06],[0,.06]],32),
 canopy:lathe([[0,-.03],[.035,-.03],[.06,-.024],[.065,-.012],[.065,0],[0,0]],48),
};

export function DiningPendant({x,z,bottom=2.5,lamp}:{x:number;z:number;bottom?:number;lamp:string}){
 const m=useMemo(()=>({brass:kit.brass(),inner:new T.MeshStandardMaterial({color:'#f4ecda',roughness:.55,side:T.DoubleSide}),glow:kit.glow(lamp,2.2),bulb:kit.glow(lamp,4),cord:new T.MeshStandardMaterial({color:'#1f1c19',roughness:.8})}),[lamp]);
 const drop=CEILING_HEIGHT-(bottom+H+.06);
 return <group position={[x,bottom,z]}>
  <mesh geometry={GEO.dome} material={m.brass} castShadow/>
  <mesh geometry={GEO.inner} material={m.inner}/>
  <mesh geometry={GEO.diffuser} material={m.glow} position={[0,.03,0]}/>
  <mesh geometry={GEO.bulb} material={m.bulb} position={[0,H*.42,0]}/>
  <mesh geometry={GEO.neck} material={m.brass} position={[0,H,0]}/>
  <mesh material={m.cord} position={[0,H+.06+drop/2,0]}><cylinderGeometry args={[.0035,.0035,drop,8]}/></mesh>
  <mesh geometry={GEO.canopy} material={m.brass} position={[0,CEILING_HEIGHT-bottom,0]}/>
 </group>;
}
