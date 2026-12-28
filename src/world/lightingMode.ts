import {create} from 'zustand';
import {THEME,PALETTES,type ThemeId} from '../data/themes';

/* =====================================================================
 * Real-time Light / Dark (Ban ngày dịu / Buổi tối ấm) lighting system.
 * Decouples time-of-day lighting from material themes so Indochine,
 * Dark Zen, Lumière and Original can all switch instantly (0 reload)
 * between crisp haze-free daylight and atmospheric 2700K evening light.
 * ===================================================================== */

export type LightingMode='light'|'dark';

const STORAGE_PREFIX='solavita.lighting.';

function defaultModeFor(id:ThemeId):LightingMode{
 return id==='zen'||id==='luxe'||id==='noir'||id==='truc'?'dark':'light';
}

function readInitialMode():LightingMode{
 try{
  const q=new URLSearchParams(location.search).get('light');
  if(q==='light'||q==='dark')return q;
  const saved=localStorage.getItem(STORAGE_PREFIX+THEME.id);
  if(saved==='light'||saved==='dark')return saved;
 }catch{/* storage unavailable */}
 return defaultModeFor(THEME.id);
}

export const useLightingMode=create<{
 mode:LightingMode;
 setMode:(mode:LightingMode)=>void;
 toggle:()=>void;
}>((set,get)=>({
 mode:readInitialMode(),
 setMode:mode=>{
  set({mode});
  try{localStorage.setItem(STORAGE_PREFIX+THEME.id,mode);}catch{/* storage unavailable */}
 },
 toggle:()=>{
  const next:LightingMode=get().mode==='light'?'dark':'light';
  get().setMode(next);
 },
}));

export interface LightingPreset{
 sky:string;
 ground:string;
 hemi:number;
 ambient:number;
 key:string;
 keyIntensity:number;
 fill:string;
 fillIntensity:number;
 env:number;
 exposure:number;
 diningFill:number;
 kitchenFill:number;
 chandelierIntensity:number;
 lightMapFloor:number;
 lightMapWalls:number;
 lightMapCeiling:number;
 windowUrl:string;
 windowIntensity:number;
 windowTurn:number;
 bloomThreshold:number;
 bloomIntensity:number;
 contrast:number;
 saturation:number;
 vignette:number;
 sheerColor:string;
 sheerOpacity:number;
 background:string;
}

const DAY_BG='radial-gradient(120% 90% at 50% 38%,#5a5246 0%,#3a342c 48%,#1d1a16 100%)';
const NIGHT_BG='radial-gradient(120% 90% at 50% 38%,#241f1a 0%,#15120f 52%,#090807 100%)';

const PRESETS:Record<ThemeId,Record<LightingMode,LightingPreset>>={
 indochine:{
  light:{
   // Crisp, balanced morning daylight: clear wood grain, zero milky Fresnel haze.
   sky:'#fff3e2',ground:'#524334',hemi:.28,ambient:.02,
   key:'#ffecd0',keyIntensity:1.65,fill:'#d2e2ff',fillIntensity:.18,
   env:.42,exposure:1.0,
   diningFill:.85,kitchenFill:2.2,chandelierIntensity:4.0,
   lightMapFloor:.86,lightMapWalls:.92,lightMapCeiling:.90,
   windowUrl:'/assets/hdri/city_day.jpg',windowIntensity:.72,windowTurn:.85,
   bloomThreshold:1.95,bloomIntensity:.14,contrast:.08,saturation:.08,vignette:.28,
   sheerColor:'#eee6d6',sheerOpacity:.42,
   background:DAY_BG,
  },
  dark:{
   // Atmospheric 2700K Indochine evening: warm brass, glowing chandelier & deep timber contrast.
   sky:'#4d4640',ground:'#1f1812',hemi:.16,ambient:.01,
   key:'#7c98c4',keyIntensity:.34,fill:'#3d3126',fillIntensity:.10,
   env:.24,exposure:.98,
   diningFill:2.15,kitchenFill:2.35,chandelierIntensity:7.6,
   lightMapFloor:.44,lightMapWalls:.48,lightMapCeiling:.58,
   windowUrl:'/assets/hdri/city_night.jpg',windowIntensity:.90,windowTurn:.12,
   bloomThreshold:1.55,bloomIntensity:.24,contrast:.09,saturation:.08,vignette:.38,
   sheerColor:'#d8cebc',sheerOpacity:.48,
   background:NIGHT_BG,
  },
 },
 zen:{
  light:{
   sky:'#fff2de',ground:'#4a4036',hemi:.36,ambient:.025,
   key:'#ffebd0',keyIntensity:1.55,fill:'#c8d9f5',fillIntensity:.20,
   env:.45,exposure:1.02,
   diningFill:1.1,kitchenFill:2.35,chandelierIntensity:4.4,
   lightMapFloor:.85,lightMapWalls:.90,lightMapCeiling:.88,
   windowUrl:'/assets/hdri/city_day.jpg',windowIntensity:.70,windowTurn:.85,
   bloomThreshold:1.95,bloomIntensity:.14,contrast:.07,saturation:.06,vignette:.28,
   sheerColor:'#d0c7b6',sheerOpacity:.48,
   background:'radial-gradient(120% 90% at 50% 38%,#4e4841 0%,#302c27 48%,#181614 100%)',
  },
  dark:{
   sky:'#50463b',ground:'#1b1714',hemi:.22,ambient:.02,
   key:'#ffd099',keyIntensity:.65,fill:'#8095b8',fillIntensity:.14,
   env:.26,exposure:.98,
   diningFill:2.8,kitchenFill:2.3,chandelierIntensity:7.2,
   lightMapFloor:.44,lightMapWalls:.48,lightMapCeiling:.58,
   windowUrl:'/assets/hdri/city_night.jpg',windowIntensity:.90,windowTurn:.10,
   bloomThreshold:1.52,bloomIntensity:.24,contrast:.09,saturation:.06,vignette:.40,
   sheerColor:'#bfb6a4',sheerOpacity:.55,
   background:PALETTES.zen.light.background,
  },
 },
 luxe:{
  light:{
   sky:'#fff4e4',ground:'#574a3e',hemi:.32,ambient:.02,
   key:'#ffeed6',keyIntensity:1.60,fill:'#d0e0fa',fillIntensity:.20,
   env:.44,exposure:1.0,
   diningFill:1.05,kitchenFill:2.3,chandelierIntensity:4.2,
   lightMapFloor:.85,lightMapWalls:.90,lightMapCeiling:.88,
   windowUrl:'/assets/hdri/city_day.jpg',windowIntensity:.72,windowTurn:.85,
   bloomThreshold:1.95,bloomIntensity:.14,contrast:.08,saturation:.06,vignette:.28,
   sheerColor:'#e8e0d2',sheerOpacity:.42,
   background:'radial-gradient(120% 90% at 50% 38%,#5a534a 0%,#3a352f 48%,#1d1a17 100%)',
  },
  dark:{
   sky:'#54483c',ground:'#1e1610',hemi:.24,ambient:.02,
   key:'#ffd9ab',keyIntensity:.78,fill:'#8fa4c8',fillIntensity:.16,
   env:.34,exposure:1.0,
   diningFill:2.8,kitchenFill:2.4,chandelierIntensity:7.5,
   lightMapFloor:.44,lightMapWalls:.48,lightMapCeiling:.58,
   windowUrl:'/assets/hdri/city_night.jpg',windowIntensity:.95,windowTurn:.35,
   bloomThreshold:1.52,bloomIntensity:.24,contrast:.09,saturation:.07,vignette:.38,
   sheerColor:'#ddd4c4',sheerOpacity:.48,
   background:PALETTES.luxe.light.background,
  },
 },
 // Hắc Mộc: dark joinery swallows light, so the warm fills carry the room (sample photos: 2700K, low key).
 noir:{
  light:{
   sky:'#fff3e2',ground:'#5a4a3c',hemi:.5,ambient:.05,
   key:'#ffeed6',keyIntensity:1.5,fill:'#d0e0fa',fillIntensity:.25,
   env:.5,exposure:1.05,
   diningFill:2.2,kitchenFill:2.2,chandelierIntensity:5,
   lightMapFloor:.85,lightMapWalls:.9,lightMapCeiling:.88,
   windowUrl:'/assets/hdri/city_day.jpg',windowIntensity:.8,windowTurn:.85,
   bloomThreshold:1.95,bloomIntensity:.14,contrast:.07,saturation:.05,vignette:.28,
   sheerColor:'#e8e0d2',sheerOpacity:.42,
   background:'radial-gradient(120% 90% at 50% 38%,#564e44 0%,#332e28 48%,#191613 100%)',
  },
  dark:{
   sky:'#5c4c3c',ground:'#241a13',hemi:.34,ambient:.04,
   key:'#ffd5a2',keyIntensity:.6,fill:'#8095b8',fillIntensity:.16,
   env:.36,exposure:1.02,
   diningFill:4.6,kitchenFill:2.6,chandelierIntensity:9,
   lightMapFloor:.44,lightMapWalls:.48,lightMapCeiling:.58,
   windowUrl:'/assets/hdri/city_night.jpg',windowIntensity:.95,windowTurn:.35,
   bloomThreshold:1.5,bloomIntensity:.26,contrast:.08,saturation:.06,vignette:.36,
   sheerColor:'#ddd4c4',sheerOpacity:.48,
   background:PALETTES.noir.light.background,
  },
 },
 // Trúc: a night restaurant. The woven bamboo and the column uplights do the work; a stronger bloom lets them glow.
 truc:{
  light:{
   sky:'#fff3e2',ground:'#4f4234',hemi:.36,ambient:.03,
   key:'#ffecd0',keyIntensity:1.5,fill:'#cfdffa',fillIntensity:.2,
   // env: Trúc reflects a capture of its own room (TrucDecor), the room's real radiance.
   env:1,exposure:1.02,
   diningFill:1.4,kitchenFill:2.3,chandelierIntensity:4.2,
   lightMapFloor:.85,lightMapWalls:.9,lightMapCeiling:.88,
   windowUrl:'/assets/hdri/city_day.jpg',windowIntensity:.75,windowTurn:.85,
   bloomThreshold:1.7,bloomIntensity:.2,contrast:.08,saturation:.07,vignette:.28,
   sheerColor:'#e4dccd',sheerOpacity:.4,
   background:'radial-gradient(120% 90% at 50% 38%,#544c42 0%,#342f29 48%,#1a1714 100%)',
  },
  dark:{
   // Night: no sun through the glazing (on the polished black marble a key light reads as a white glare).
   sky:'#4e4236',ground:'#1a140f',hemi:.2,ambient:.015,
   key:'#c9d4ff',keyIntensity:.08,fill:'#7f95bd',fillIntensity:.1,
   env:1,exposure:1.0,
   diningFill:2.4,kitchenFill:2.3,chandelierIntensity:6,
   lightMapFloor:.44,lightMapWalls:.48,lightMapCeiling:.58,
   windowUrl:'/assets/hdri/city_night.jpg',windowIntensity:.95,windowTurn:.35,
   bloomThreshold:1.35,bloomIntensity:.34,contrast:.1,saturation:.1,vignette:.4,
   sheerColor:'#cfc4b2',sheerOpacity:.35,
   background:PALETTES.truc.light.background,
  },
 },
 original:{
  light:{
   sky:'#fff6ea',ground:'#6f6454',hemi:.82,ambient:.12,
   key:'#ffefd6',keyIntensity:2.05,fill:'#cfe0ff',fillIntensity:.36,
   env:.46,exposure:1.04,
   diningFill:0,kitchenFill:2.8,chandelierIntensity:4.0,
   lightMapFloor:1,lightMapWalls:1,lightMapCeiling:1,
   windowUrl:'/assets/hdri/city_day.jpg',windowIntensity:.75,windowTurn:.85,
   bloomThreshold:1.95,bloomIntensity:.14,contrast:.06,saturation:.05,vignette:.24,
   sheerColor:'#eee6d6',sheerOpacity:.42,
   background:'',
  },
  dark:{
   sky:'#48505c',ground:'#1e1c1a',hemi:.26,ambient:.04,
   key:'#8ba6cf',keyIntensity:.62,fill:'#4c5c75',fillIntensity:.18,
   env:.26,exposure:.98,
   diningFill:1.55,kitchenFill:2.4,chandelierIntensity:6.5,
   lightMapFloor:.5,lightMapWalls:.5,lightMapCeiling:.5,
   windowUrl:'/assets/hdri/city_night.jpg',windowIntensity:.85,windowTurn:.12,
   bloomThreshold:1.60,bloomIntensity:.22,contrast:.08,saturation:.06,vignette:.36,
   sheerColor:'#d8cebc',sheerOpacity:.48,
   background:'radial-gradient(120% 90% at 50% 38%,#24282b 0%,#15181a 52%,#0a0c0d 100%)',
  },
 },
};

export function getLightingPreset(mode:LightingMode):LightingPreset{
 return PRESETS[THEME.id][mode];
}
