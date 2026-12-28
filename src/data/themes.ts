import {VERSION} from './versions';
import {FLOOR,IS_RESTAURANT,themeKey} from './building';

/* =====================================================================
 * Display themes.
 *  - 'original'  : SOLAVITA Gốc — the existing presentation, untouched (default).
 *  - 'indochine' : Bản thực tế · Warm Indochine Heritage (Theme 02, primary).
 *  - 'zen'       : Bản thực tế · Dark Oriental Zen (Theme 01, evening / executive night).
 *  - 'luxe'      : Bản thực tế · Lumière (free design): black-and-gold onyx, Calacatta marble, herringbone oak,
 *                  emerald velvet, cognac leather and champagne bronze under warm evening light.
 *  - 'noir'      : Hắc Mộc — floor 1 (lobby): near-black oak, black stone with gold veins, amber leather.
 *  - 'truc'      : Trúc — floor 3 at night, after the bamboo-forest restaurant photos (assets/sample_assets/WhatsApp
 *                  Unknown 2026-12-27…): woven bamboo serpents under a dark ceiling, uplit green bamboo columns,
 *                  Nero Marquina floor, carved cream plaster, fluted walnut, backlit gold lacquer, blue-and-white ceramics.
 * Each floor lists the themes it offers (data/floors/*) and remembers its own choice.
 * The two realistic themes share one corrected floor (see realistic.ts) and differ only
 * in finishes and lighting. The plan is patched at load, so switching reloads the page
 * (navigation grids and the registry are built once at start-up).
 * Realistic themes exist only for the drawing revision they were checked against.
 * ===================================================================== */

export type ThemeId='original'|'indochine'|'zen'|'luxe'|'noir'|'truc';
export interface Theme{id:ThemeId;short:string;label:string;realistic:boolean;description:string}

const ALL_THEMES:Theme[]=[
 {id:'original',short:'Gốc',label:'SOLAVITA Gốc',realistic:false,description:'Bản hiện tại, giữ nguyên hoàn toàn'},
 {id:'indochine',short:'Indochine',label:'Bản thực tế · Warm Indochine Heritage',realistic:true,description:'Gỗ óc chó ấm, đá kem, hoa lá Đông Dương · ban ngày'},
 {id:'zen',short:'Dark Zen',label:'Bản thực tế · Dark Oriental Zen',realistic:true,description:'Gỗ than chì, thủy mặc, đá đen vân vàng · ca tối 2700K'},
 {id:'noir',short:'Hắc Mộc',label:'Bản thực tế · Hắc Mộc',realistic:true,description:'Gỗ sồi gần đen, đá đen vân vàng, kệ đèn LED ấm, da hổ phách, thảm xanh navy · theo bộ ảnh mẫu tầng khác'},
 {id:'luxe',short:'Lumière',label:'Bản thực tế · Lumière',realistic:true,description:'Onyx đen vân vàng, đá Calacatta, sàn xương cá, nhung lục bảo, đồng champagne · tối 2700K'},
 {id:'truc',short:'Trúc',label:'Bản thực tế · Trúc',realistic:true,description:'Rừng tre về đêm: dải tre đan phát sáng, cột tre xanh, sàn đá đen vân trắng, tường kem chạm nổi, quầy gỗ múi, sơn mài vàng son, gốm men lam'},
];

// Order = order of the buttons; the first theme of a floor is its default.
export const THEMES:Theme[]=FLOOR.themes.map(id=>ALL_THEMES.find(t=>t.id===id)!);

export const THEME_KEY=themeKey(FLOOR.id);
/** Drawing revision the realistic floor corrections were checked against. */
export const REALISTIC_VERSION='v11.14';
export const REALISTIC_AVAILABLE=!IS_RESTAURANT||VERSION.id===REALISTIC_VERSION;

const read=()=>{try{return localStorage.getItem(THEME_KEY);}catch{return null;}};
const chosen=THEMES.find(t=>t.id===read());
/** Without a saved choice a floor may open in its preferred realistic theme (floor 3: Trúc), when that floor is available. */
const preferred=FLOOR.defaultTheme&&REALISTIC_AVAILABLE?THEMES.find(t=>t.id===FLOOR.defaultTheme):undefined;
/** Theme in use. Falls back to the original whenever the realistic floor is not available. */
export const THEME:Theme=chosen&&(!chosen.realistic||REALISTIC_AVAILABLE)?chosen:preferred??THEMES[0];
/** True for the realistic floor (either realistic theme). */
export const REALISTIC=THEME.realistic;

/* ---------- Finishes & light per realistic theme ----------
 * HEX values follow THEMES_MASTER_GUIDE.md and each THEME_DESCRIPTION.md
 * (assets/sample_assets/…/01_Theme_Dark_Oriental_Zen, 02_Theme_Warm_Indochine_Heritage). */
export interface Palette{
 /** Joinery wood (panels, column wainscot, bar slats, cabinets) and its shadow tone. */
 wood:string;woodDark:string;
 /** Timber floor of the dining room / lounge. */
 floor:string;floorLounge:string;
 /** Lobby & corridor stone floor: base, vein. */
 lobby:[string,string];
 /** Front-of-house wall paint, grasscloth inset, ceiling, crown cornice. */
 wall:string;grasscloth:string;ceiling:string;cornice:string;
 /** Counter / table stone: base, vein. */
 stone:[string,string];
 /** Washroom stone (walls & floor field): base, vein; floor border stone. */
 wcStone:[string,string];wcBorder:[string,string];
 /** Upholstery: banquette, seat cushions, lounge linen. */
 fabric:string;fabricAlt:string;linen:string;
 /** Accent ceramic (cobalt / black glaze), brass, warm lamp light. */
 accent:string;brass:string;lamp:string;
 /** Rug field & border. */
 rug:[string,string];
 /** Decorative column treatment. */
 column:'chinoiserie'|'shoji'|'onyx'|'noir'|'bamboo';
 /** Large painting on the wall behind the bar. */
 painting:'teal-botanical'|'ink-pine'|'gold-pine'|'moon-lacquer';
 /** Ceiling over the round table & flower table. */
 ceilingFeature:'flat'|'stepped-circle';
 /** Washroom mirror. */
 mirror:'quatrefoil'|'led-bars';
 /** GLB tints (multiplied into the Blender materials). */
 tint:{walnut:string;leather:string;stone:string;brass:string};
 light:{sky:string;ground:string;hemi:number;ambient:number;key:string;keyIntensity:number;fill:string;fillIntensity:number;exposure:number;env:number;background:string};
}
export const PALETTES:Record<Exclude<ThemeId,'original'>,Palette>={
 indochine:{
  wood:'#5c4330',woodDark:'#33251a',floor:'#5b4330',floorLounge:'#4a3526',lobby:['#d9d1bf','#ab9c83'],
  wall:'#e8dfcd',grasscloth:'#bbbbac',ceiling:'#e6dfd0',cornice:'#5c4330',
  stone:['#ddd5c3','#ab9c83'],wcStone:['#d9d1bf','#b4a58a'],wcBorder:['#301c0d','#83643b'],
  fabric:'#3f5e5d',fabricAlt:'#cbbd9f',linen:'#d6cfc0',
  accent:'#2d4260',brass:'#b08d57',lamp:'#ffd9a0',rug:['#2d4260','#e9e1cf'],
  column:'chinoiserie',painting:'teal-botanical',ceilingFeature:'flat',mirror:'quatrefoil',
  tint:{walnut:'#f2dccb',leather:'#fff6e8',stone:'#ffffff',brass:'#fff1d8'},
  light:{sky:'#fff1db',ground:'#544332',hemi:.46,ambient:.05,key:'#ffe5bc',keyIntensity:2.95,fill:'#d7e3ff',fillIntensity:.22,exposure:1.08,env:.72,
   background:'radial-gradient(120% 90% at 50% 38%,#5a5246 0%,#3a342c 48%,#1d1a16 100%)'},
 },
 zen:{
  wood:'#36322b',woodDark:'#1d1815',floor:'#43382e',floorLounge:'#33261d',lobby:['#2a2520','#8c7350'],
  wall:'#4a463d',grasscloth:'#6b665a',ceiling:'#d1cec8',cornice:'#282722',
  stone:['#595347','#8f7d5f'],wcStone:['#16130f','#9a7a4a'],wcBorder:['#0f0d0a','#736250'],
  fabric:'#988d79',fabricAlt:'#786e65',linen:'#85806e',
  accent:'#1b1a18',brass:'#8a6f45',lamp:'#ffc887',rug:['#d1cec8','#988d79'],
  column:'shoji',painting:'ink-pine',ceilingFeature:'stepped-circle',mirror:'led-bars',
  tint:{walnut:'#6e6860',leather:'#b5a68c',stone:'#8f877a',brass:'#c9a978'},
  light:{sky:'#ffe2b8',ground:'#2a2420',hemi:.55,ambient:.1,key:'#ffcf94',keyIntensity:1.15,fill:'#9fb0d0',fillIntensity:.18,exposure:.98,env:.35,
   background:'radial-gradient(120% 90% at 50% 38%,#2a2621 0%,#171512 52%,#0a0908 100%)'},
 },
 noir:{
  wood:'#33291f',woodDark:'#17120f',floor:'#5a3f2d',floorLounge:'#4b3425',lobby:['#e0d5c1','#8a7a60'],
  wall:'#cdbfa8',grasscloth:'#cdbfa8',ceiling:'#d8ccb8',cornice:'#2a211a',
  stone:['#16130f','#9a7a4a'],wcStone:['#16130f','#9a7a4a'],wcBorder:['#0f0d0a','#736250'],
  fabric:'#a8733c',fabricAlt:'#c9b48c',linen:'#cdbb9b',
  accent:'#1f2c4a',brass:'#b08a52',lamp:'#ffcb8e',rug:['#a08656','#7d6438'],
  column:'noir',painting:'ink-pine',ceilingFeature:'stepped-circle',mirror:'led-bars',
  tint:{walnut:'#5d4a3c',leather:'#d99a58',stone:'#8f877a',brass:'#ffe2b4'},
  light:{sky:'#ffe6c4',ground:'#2b211a',hemi:.6,ambient:.1,key:'#ffd7a6',keyIntensity:1.4,fill:'#a9b8d8',fillIntensity:.2,exposure:1.0,env:.4,
   background:'radial-gradient(120% 90% at 50% 38%,#2b2620 0%,#16130f 52%,#090807 100%)'},
 },
 luxe:{
  wood:'#3b2a20',woodDark:'#1a1310',floor:'#9a7150',floorLounge:'#7a5638',lobby:['#efece6','#8f8a83'],
  wall:'#ece5d8',grasscloth:'#d9d0c0',ceiling:'#f0ebe2',cornice:'#e6dccb',
  stone:['#f1eee8','#8d8a85'],wcStone:['#16130f','#9a7a4a'],wcBorder:['#0f0d0a','#736250'],
  fabric:'#1d4a3b',fabricAlt:'#ebe4d6',linen:'#ddd3c2',
  accent:'#121212',brass:'#c4a36b',lamp:'#ffd3a0',rug:['#1b1b1d','#c4a36b'],
  column:'onyx',painting:'gold-pine',ceilingFeature:'stepped-circle',mirror:'led-bars',
  tint:{walnut:'#8c6f5c',leather:'#e0a56e',stone:'#ffffff',brass:'#ffeccc'},
  light:{sky:'#ffe9cc',ground:'#2e231b',hemi:.75,ambient:.13,key:'#ffd9ab',keyIntensity:1.7,fill:'#b9c6e2',fillIntensity:.22,exposure:1.03,env:.55,
   background:'radial-gradient(120% 90% at 50% 38%,#2d2721 0%,#171310 52%,#090807 100%)'},
 },
 // Trúc: the photos are night shots. A charcoal ceiling and black marble let the woven bamboo and the uplit
 // green columns carry the room; walnut is a red-brown figured veneer, upholstery a taupe leather.
 truc:{
  wood:'#5a3524',woodDark:'#1c1411',floor:'#151515',floorLounge:'#151515',lobby:['#151515','#d9d9d9'],
  wall:'#c9b796',grasscloth:'#c9b796',ceiling:'#2b2723',cornice:'#2a221d',
  stone:['#141414','#d6d6d6'],wcStone:['#16130f','#9a7a4a'],wcBorder:['#0f0d0a','#736250'],
  fabric:'#6e5a46',fabricAlt:'#b9a585',linen:'#a8977b',
  accent:'#1f3f8c',brass:'#b88f55',lamp:'#ffc78a',rug:['#26302a','#a88a52'],
  column:'bamboo',painting:'moon-lacquer',ceilingFeature:'flat',mirror:'led-bars',
  tint:{walnut:'#8a5f4a',leather:'#a88a6c',stone:'#3a3a3a',brass:'#ffe4bf'},
  light:{sky:'#5a4a3a',ground:'#1c1510',hemi:.22,ambient:.02,key:'#ffcf9a',keyIntensity:.6,fill:'#7f95bd',fillIntensity:.14,exposure:1.0,env:.3,
   background:'radial-gradient(120% 90% at 50% 38%,#29241e 0%,#14110e 52%,#080706 100%)'},
 },
};
/** Palette of the active realistic theme (null for the original). */
export const PALETTE:Palette|null=THEME.id==='original'?null:PALETTES[THEME.id];

export function setTheme(id:ThemeId){
 if(id===THEME.id)return;
 try{localStorage.setItem(THEME_KEY,id);}catch{/* storage unavailable */}
 location.reload();
}
