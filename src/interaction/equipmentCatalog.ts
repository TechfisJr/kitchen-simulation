import type {InteractionConfig,ActionSpec} from './types';
import type {ContentPack} from '../content/schema';
export const equipmentActions:[string,string,string,number][]=[
 ['chop','Cắt nguyên liệu đang cầm','cuttingtool',2],
 ['set_temperature','Đặt nhiệt độ','thermostat',.5],['set_timer','Đặt thời gian','cycle',.5],['select_program','Chọn chương trình','cycle',.5],
 ['start_cycle','Bắt đầu chu trình','cycle',.7],['pause_cycle','Tạm dừng chu trình','cycle',.4],['resume_cycle','Tiếp tục chu trình','cycle',.4],['stop_cycle','Dừng chu trình','cycle',.4],
 ['preheat','Làm nóng trước','thermal',.7],['cool_down','Tắt và làm nguội','thermal',.5],
 ['fill_oil','Châm dầu','fryer',2],['drain_oil','Xả dầu','fryer',2],['lower_basket','Hạ giỏ chiên','fryer',.7],['raise_basket','Nâng giỏ chiên','fryer',.7],
 ['defrost','Xả đông kho trống','cold',3],['collect_ice','Lấy 5 phần đá vào vật chứa','ice',1],
 ['fill_sink','Tích nước vào chậu','water',2],['drain_sink','Xả nước chậu','water',1],['wash_hands','Rửa tay','water',3],
 ['empty_bin','Đổ rác','waste',2],['sanitize','Khử khuẩn bề mặt','cleanable',2],['clean_filter','Vệ sinh bộ lọc','filter',2],
 ['open_drawer','Mở ngăn kéo','drawers',.7],['close_drawer','Đóng ngăn kéo','drawers',.7],
 ['lock','Khóa cửa đang đóng','lockable',.5],['unlock','Mở khóa','lockable',.5],
 ['flush','Xả bồn cầu','toilet',2],['unclog','Thông phễu thu sàn','drain',2],['water_plant','Tưới cây','plant',2],
];
const groups:Record<string,string[]>={
 combi_oven_compact:['thermal','thermostat','cycle','oven','openable','storage','switchable'],
 induction_frytop_oven:['thermal','thermostat','cycle','hotplate'],
 induction_cooktop_4:['thermal','thermostat','cycle','hotplate'],induction_wok:['thermal','thermostat','cycle','hotplate'],
 electric_fryer_single:['thermal','thermostat','cycle','fryer','storage','switchable','adjustable'],
 dishwasher_hood_type:['cycle','washer','openable','storage','switchable','filter'],under_counter_washer:['cycle','washer','openable','storage','switchable','filter'],
 ice_maker_bin:['cycle','ice','openable','switchable','filter'],exhaust_hood:['adjustable','filter'],heating_lamp_ceiling:['adjustable'],
 storage_counter:['storage','openable','surface'],credenza_sideboard:['storage','openable','surface'],waiter_station:['storage','openable','surface'],reception_cashier:['storage','openable','surface'],
 counter_chiller_1d2dr:['drawers'],wc_lavabo:['water','switchable'],wc_toilet:['toilet'],floor_drain:['drain'],planter_divider:['plant'],
 sim_pan:['storage'],prep_knife:['cuttingtool'],
};
export function equipmentPrograms(caps:string[]){return caps.includes('washer')?['eco','normal','intensive']:caps.includes('oven')?['bake','steam','combi']:caps.includes('ice')?['ice']:['cook','simmer'];}
export function temperatureRange(caps:string[]):[number,number,number]{return caps.includes('freezing')?[-24,-12,-18]:caps.includes('cold')?[0,10,4]:caps.includes('fryer')?[120,190,170]:caps.includes('oven')?[40,250,180]:[40,220,160];}
/** Add missing built-in operations without replacing authored actions or existing slots. */
export function extendEquipment(config:InteractionConfig,pack:ContentPack){
 for(const [id,name,cap,duration]of equipmentActions)if(!config.actions.some(a=>a.id===id))config.actions.push({id,name,processor:id,duration,navigate:true,anchor:'contact',actorCapabilities:['manipulate'],targetCapabilities:[cap],conditions:[],effects:[],animation:{pose:id,speed:1,contact:.65},failure:'continue'} as ActionSpec);
 for(const d of pack.definitions){const p=config.profiles[d.id];if(!p)continue;const extra=[...(groups[d.id]||[])];if(/chiller|freezer/.test(d.id))extra.push('cold','thermostat');if(/freezer/.test(d.id))extra.push('freezing');if(d.id.startsWith('door_'))extra.push('lockable');if(d.id==='sink_counter_trash')extra.push('waste');
 if(p.capabilities.includes('portable')&&!p.capabilities.includes('ingredient'))extra.push('dishware');p.capabilities=[...new Set([...p.capabilities,...extra])];if(['exhaust_hood','heating_lamp_ceiling'].includes(d.id)){p.anchors=p.anchors.map(a=>a.id==='contact'?{...a,kind:'control',position:[0,-.9,-.9]}:a);}
 const caps=p.capabilities,w=Number(d.properties.width),h=Number(d.properties.height),z=Number(d.properties.depth);
 if(caps.includes('storage')&&!p.slots.some(s=>s.kind==='storage')){const pan=d.id==='sim_pan';for(let i=0;i<(pan?1:2);i++)p.slots.push({id:'storage-'+i,kind:'storage',position:[0,pan?h*.5:h*(.38+i*.24)+.015,0],size:[w*.88,pan?.16:h*.25,z*.85],accepts:pan||caps.includes('fryer')?['ingredient']:caps.includes('washer')?['dishware']:['portable']});p.capacity=12;}
 if(caps.includes('surface')&&!p.slots.some(s=>s.kind==='surface'))p.slots.push({id:'surface-0',kind:'surface',position:[0,h+.035,0],size:[w-.025,.8,z-.025],accepts:['portable','equipment']});
 const extraActions=new Set([...equipmentActions.map(a=>a[0]),'open','close','insert','transfer','place','wipe','on','off','adjust']);
 for(const a of config.actions)if(extraActions.has(a.id)&&a.targetCapabilities.every(c=>caps.includes(c))&&!p.actions.includes(a.id))p.actions.push(a.id);
 }
 return config;
}
export function equipmentDefaults(caps:string[]){return {cycle:'idle',cycleRemaining:0,cycleDuration:30,program:equipmentPrograms(caps)[0],temperature:22,targetTemperature:temperatureRange(caps)[2],oil:false,basketDown:false,iceUnits:0,waterLevel:0,drawerOpen:false,locked:false,sanitized:false,filterClean:true};}
