import * as T from 'three';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {HDRLoader} from 'three/examples/jsm/loaders/HDRLoader.js';
import {Reflector} from 'three/examples/jsm/objects/Reflector.js';
import {EffectComposer,RenderPass,EffectPass,BloomEffect,SMAAEffect,ToneMappingEffect,ToneMappingMode,VignetteEffect} from 'postprocessing';
import {N8AOPostPass} from 'n8ao';
import {WebGLPathTracer,PhysicalCamera} from 'three-gpu-pathtracer';
import {ribbonGeometry,plinthGeometry} from './geometry';

/* =====================================================================
 * Sculpture demo: polished gold ribbon with kintsugi marble outer skin on a
 * black-and-gold marble plinth, warm limewash wall, polished stone floor.
 * Two render modes on the same scene:
 *  - Realtime (default): shadow maps, image-based light, planar floor
 *    reflection, ambient occlusion, bloom on gold glints, SMAA.
 *  - Ảnh thật: progressive GPU path tracing (true reflections, soft shadows,
 *    depth of field). Needs a discrete GPU; integrated GPUs stall on it.
 * Textures: scripts/build-sculpture-textures.py. HDRI: Poly Haven (CC0).
 * ===================================================================== */

const A='/assets/sculpture/';
const status=document.querySelector('#status') as HTMLElement;

const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
renderer.setSize(innerWidth,innerHeight);
renderer.toneMapping=T.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.0;
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=T.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const scene=new T.Scene();
scene.background=new T.Color('#d8cbb9');

const camera=new PhysicalCamera(30,innerWidth/innerHeight,.05,60);
camera.fStop=5.6;camera.apertureBlades=7;
const HERO={pos:new T.Vector3(-2.45,1.3,4.1),target:new T.Vector3(0,.84,0)};
camera.position.copy(HERO.pos);
const controls=new OrbitControls(camera,renderer.domElement);
controls.target.copy(HERO.target);controls.enableDamping=true;controls.maxPolarAngle=Math.PI*.495;controls.minDistance=1.2;controls.maxDistance=6.5;
controls.update();

// ---------- textures ----------
const loader=new T.TextureLoader();
const aniso=renderer.capabilities.getMaxAnisotropy();
async function tex(name:string,color:boolean,repeat=1){
 const t=await loader.loadAsync(A+name);
 t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(repeat,repeat);t.anisotropy=Math.min(8,aniso);
 if(color)t.colorSpace=T.SRGBColorSpace;
 return t;
}
const [whiteC,whiteO,darkC,darkO,floorC,floorO,plasterC,env]=await Promise.all([
 tex('marble-white-color.jpg',true),tex('marble-white-orm.jpg',false),
 tex('marble-dark-color.jpg',true),tex('marble-dark-orm.jpg',false),
 tex('floor-color.jpg',true,7),tex('floor-orm.jpg',false,7),
 tex('plaster-color.jpg',true,2),
 new HDRLoader().loadAsync('/assets/hdri/interior_2k.hdr'),
]);
env.mapping=T.EquirectangularReflectionMapping;
scene.environment=env;
scene.environmentIntensity=.7;
scene.environmentRotation.set(0,-Math.PI*.55,0);

// ---------- materials ----------
// Polished gold: measured F0 of gold, near-mirror finish.
const gold=new T.MeshPhysicalMaterial({color:new T.Color().setRGB(1.0,.77,.36,T.LinearSRGBColorSpace),metalness:1,roughness:.04});
// Marble skins: ORM map drives roughness (G) and metalness (B) so the kintsugi veins are real metal under a polished clear coat.
const stone=(map:T.Texture,orm:T.Texture,coat:number)=>new T.MeshPhysicalMaterial({map,roughnessMap:orm,metalnessMap:orm,roughness:1,metalness:1,clearcoat:coat,clearcoatRoughness:.03});
const marbleWhite=stone(whiteC,whiteO,.8);
const marbleDark=stone(darkC,darkO,.9);
const floorMat=new T.MeshPhysicalMaterial({map:floorC,roughnessMap:floorO,roughness:1,metalness:0,clearcoat:.25,clearcoatRoughness:.08});
const wallMat=new T.MeshStandardMaterial({map:plasterC,roughness:.92,metalness:0});

// ---------- objects ----------
const PLINTH_H=.14;
const sculpture=new T.Mesh(ribbonGeometry(PLINTH_H),[gold,marbleWhite]);
sculpture.castShadow=sculpture.receiveShadow=true;
scene.add(sculpture);
const plinth=new T.Mesh(plinthGeometry(.66,PLINTH_H),marbleDark);
plinth.castShadow=plinth.receiveShadow=true;
plinth.position.set(.04,0,.05);
scene.add(plinth);
const floor=new T.Mesh(new T.PlaneGeometry(24,24),floorMat);
floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);
const wall=new T.Mesh(new T.PlaneGeometry(24,10),wallMat);
wall.position.set(0,5,-2.4);wall.receiveShadow=true;scene.add(wall);

// Low warm sun through a window behind the viewer's right shoulder: sunlit panes land on the wall behind the piece.
const SUN_DIR=new T.Vector3(2.6,1.55,5.5).normalize();
const sun=new T.DirectionalLight(new T.Color('#ffd9ad'),4.2);
sun.position.copy(SUN_DIR).multiplyScalar(14);sun.castShadow=true;
sun.shadow.mapSize.set(4096,4096);sun.shadow.bias=-.0008;sun.shadow.normalBias=.06;sun.shadow.radius=5;
Object.assign(sun.shadow.camera,{left:-5,right:5,top:5,bottom:-5,near:1,far:30});
scene.add(sun);
scene.add(new T.HemisphereLight('#fff3e2','#8d7b68',.25));

// Window wall between the sun and the room: its panes print sunlit patches on the wall and floor.
{
 const W=8,H=6,shape=new T.Shape();
 shape.moveTo(-W,-H);shape.lineTo(W,-H);shape.lineTo(W,H);shape.lineTo(-W,H);shape.lineTo(-W,-H);
 const pane=(x:number,y:number,w:number,h:number)=>{const p=new T.Path();p.moveTo(x,y);p.lineTo(x,y+h);p.lineTo(x+w,y+h);p.lineTo(x+w,y);p.lineTo(x,y);shape.holes.push(p);};
 for(let cx=0;cx<3;cx++)for(let cy=0;cy<2;cy++)pane(-.4+cx*.9,-.75+cy*1.06,.82,.98);
 const frame=new T.Mesh(new T.ShapeGeometry(shape),new T.MeshStandardMaterial({color:'#e8ddd0',roughness:.9,side:T.DoubleSide}));
 frame.castShadow=true;
 frame.position.copy(SUN_DIR).multiplyScalar(8.5);
 frame.lookAt(frame.position.clone().sub(SUN_DIR));
 scene.add(frame);
}

// ---------- realtime extras ----------
// Planar mirror under a slightly translucent polished floor = a soft stone reflection.
const dpr=renderer.getPixelRatio();
const mirror=new Reflector(new T.PlaneGeometry(24,24),{textureWidth:Math.round(innerWidth*dpr*.6),textureHeight:Math.round(innerHeight*dpr*.6),color:new T.Color('#8a8580'),clipBias:.002});
mirror.rotation.x=-Math.PI/2;mirror.position.y=-.001;
scene.add(mirror);
function floorForRealtime(on:boolean){
 mirror.visible=on;
 floorMat.transparent=on;floorMat.opacity=on?.8:1;floorMat.needsUpdate=true;
}
floorForRealtime(true);

const composer=new EffectComposer(renderer,{frameBufferType:T.HalfFloatType});
composer.addPass(new RenderPass(scene,camera));
const ao=new N8AOPostPass(scene,camera,innerWidth,innerHeight);
Object.assign(ao.configuration,{aoRadius:.35,distanceFalloff:1,intensity:2.2,aoSamples:16,denoiseSamples:8,color:new T.Color('#2a2118')});
composer.addPass(ao);
composer.addPass(new EffectPass(camera,
 new BloomEffect({mipmapBlur:true,luminanceThreshold:1.05,luminanceSmoothing:.2,intensity:.55}),
 new ToneMappingEffect({mode:ToneMappingMode.ACES_FILMIC}),
 new VignetteEffect({offset:.3,darkness:.38}),
 new SMAAEffect(),
));

// ---------- path tracer (built on first use) ----------
let tracer:WebGLPathTracer|null=null;
function ensureTracer(){
 if(tracer)return tracer;
 tracer=new WebGLPathTracer(renderer);
 tracer.bounces=6;
 tracer.transmissiveBounces=2;
 tracer.filterGlossyFactor=.35;
 tracer.minSamples=1;
 // Small tiles keep each frame short so the page stays responsive.
 tracer.tiles.set(4,4);
 tracer.renderScale=+(new URLSearchParams(location.search).get('scale')||.5);
 floorForRealtime(false);
 tracer.setScene(scene,camera);
 return tracer;
}

let mode:'pt'|'rt'='rt';
const ptBtn=document.querySelector('#pt') as HTMLButtonElement,rtBtn=document.querySelector('#rt') as HTMLButtonElement;
function setMode(m:'pt'|'rt'){
 mode=m;ptBtn.classList.toggle('on',m==='pt');rtBtn.classList.toggle('on',m==='rt');
 // Realtime does tone mapping in the post chain; the path tracer uses the renderer's.
 renderer.toneMapping=m==='pt'?T.ACESFilmicToneMapping:T.NoToneMapping;
 if(m==='pt'){const t=ensureTracer();floorForRealtime(false);t.updateMaterials();t.reset();}
 else floorForRealtime(true);
}
setMode('rt');
ptBtn.onclick=()=>setMode('pt');
rtBtn.onclick=()=>setMode('rt');
(document.querySelector('#hero') as HTMLButtonElement).onclick=()=>{camera.position.copy(HERO.pos);controls.target.copy(HERO.target);controls.update();};

function focus(){camera.focusDistance=camera.position.distanceTo(controls.target);}
focus();
controls.addEventListener('change',()=>{focus();tracer?.updateCamera();});

addEventListener('resize',()=>{
 renderer.setSize(innerWidth,innerHeight);composer.setSize(innerWidth,innerHeight);
 camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();tracer?.updateCamera();
});

// Chrome's default Direct3D 11 backend miscompiles the path-tracing shader on some GPUs (output stays 0).
// Check once after a few samples and fall back to realtime with a hint.
let checked=false,broken=false;
function tracerWorks(t:WebGLPathTracer){
 const rt=t.target,px=new Float32Array(4);
 for(const [x,y] of [[.5,.5],[.3,.7],[.7,.3]]){
  renderer.readRenderTargetPixels(rt,Math.floor(x*rt.width),Math.floor(y*rt.height),1,1,px);
  if(px[3]>0||px[0]>0)return true;
 }
 return false;
}

renderer.setAnimationLoop(()=>{
 controls.update();
 if(mode==='rt'||!tracer){
  composer.render();
  status.textContent=broken?'Realtime · path tracing không chạy trên Direct3D: chrome://flags/#use-angle → OpenGL':'Realtime';
  return;
 }
 if(tracer.samples<1){renderer.toneMapping=T.ACESFilmicToneMapping;renderer.render(scene,camera);}
 tracer.renderSample();
 if(!checked&&tracer.samples>=2){checked=true;if(!tracerWorks(tracer)){broken=true;setMode('rt');}}
 status.textContent=tracer.samples<1?'Ảnh thật · đang dựng (cần GPU rời)…':`Ảnh thật · ${Math.floor(tracer.samples)} mẫu`;
});

// Hook for automated screenshots.
(window as unknown as {sculpture:object}).sculpture={scene,camera,controls,get tracer(){return tracer;},renderer,setMode,HERO};
