/* Stroke icon set (24×24, line style) used across the HUD. */
const P:Record<string,string>={
 compass:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z M15.5 8.5l-2 5-5 2 2-5 5-2Z',
 play:'M7 4.5v15l12-7.5-12-7.5Z',
 layers:'M12 3 2.5 8 12 13l9.5-5L12 3Z M2.5 12.5 12 17.5l9.5-5 M2.5 16.5 12 21.5l9.5-5',
 search:'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Z M20.5 20.5 16 16',
 help:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z M9.3 9.2a2.8 2.8 0 0 1 5.4 1c0 1.9-2.7 2.4-2.7 4 M12 17.6h.01',
 bell:'M6 9a6 6 0 1 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9Z M10.2 20a2 2 0 0 0 3.6 0',
 settings:'M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Z M19.4 13.5l1.6 1.2-1.8 3.1-1.9-.6a7 7 0 0 1-2 1.2l-.4 2h-3.6l-.4-2a7 7 0 0 1-2-1.2l-1.9.6-1.8-3.1 1.6-1.2a7 7 0 0 1 0-2.4L3.2 9.3 5 6.2l1.9.6a7 7 0 0 1 2-1.2l.4-2h3.6l.4 2a7 7 0 0 1 2 1.2l1.9-.6 1.8 3.1-1.6 1.2a7 7 0 0 1 0 2.4Z',
 cube:'M12 2.8 20 7.3v9.4l-8 4.5-8-4.5V7.3l8-4.5Z M4 7.3l8 4.6 8-4.6 M12 11.9v9.3',
 users:'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5 M16 4.3a3.5 3.5 0 0 1 0 6.4 M18.5 14.8c1.7.8 2.7 2.5 3 5.2',
 box:'M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5v-9Z M3.5 7.5 12 12l8.5-4.5 M12 12v9 M7.8 5.2l8.4 4.6',
 clipboard:'M9 4h6v3H9z M9 5.5H6.5v15h11v-15H15 M9 11h6 M9 15h4',
 clapper:'M3.5 9.5h17v10h-17z M3.5 9.5l1.4-5 15.6 4.3 M8.2 5.3l2 4.2 M13.5 6.7l2 4',
 image:'M3.5 4.5h17v15h-17z M8.5 10.5a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6Z M20.5 15.5l-5-5-9 9',
 chevronsLeft:'M11 17l-5-5 5-5 M18 17l-5-5 5-5',
 chevronsRight:'M13 17l5-5-5-5 M6 17l5-5-5-5',
 chevronRight:'M9 6l6 6-6 6',
 chevronDown:'M6 9l6 6 6-6',
 home:'M3.5 11 12 4l8.5 7 M5.5 9.5V20h13V9.5 M10 20v-5.5h4V20',
 cursor:'M5 3.5l13.5 7-6 1.6-2.5 6.4L5 3.5Z',
 move:'M12 3v18 M3 12h18 M12 3l-2.5 2.5 M12 3l2.5 2.5 M12 21l-2.5-2.5 M12 21l2.5-2.5 M3 12l2.5-2.5 M3 12l2.5 2.5 M21 12l-2.5-2.5 M21 12l-2.5 2.5',
 rotate:'M20 12a8 8 0 1 1-2.4-5.7 M20 4v4.5h-4.5',
 undo:'M9 14 4 9l5-5 M4 9h10.5a5.5 5.5 0 0 1 0 11H11',
 redo:'M15 14l5-5-5-5 M20 9H9.5a5.5 5.5 0 0 0 0 11H13',
 sun:'M12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Z M12 2v2 M12 20v2 M4.2 4.2l1.4 1.4 M18.4 18.4l1.4 1.4 M2 12h2 M20 12h2 M4.2 19.8l1.4-1.4 M18.4 5.6l1.4-1.4',
 maximize:'M8 3.5H3.5V8 M16 3.5h4.5V8 M8 20.5H3.5V16 M16 20.5h4.5V16',
 minus:'M5 12h14',
 plus:'M12 5v14 M5 12h14',
 fit:'M4 9V4h5 M20 9V4h-5 M4 15v5h5 M20 15v5h-5 M9 9h6v6H9z',
 iso:'M12 3 20.5 8v8L12 21l-8.5-5V8L12 3Z M12 21v-8.5 M3.5 8 12 12.5 20.5 8',
 follow:'M12 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z M6 21c.4-4.6 2.5-7.5 6-7.5s5.6 2.9 6 7.5',
 eye:'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
 grid:'M4 4h16v16H4z M4 12h16 M12 4v16',
 pin:'M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11Z M12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
 ruler:'M3.5 15.5 15.5 3.5l5 5-12 12-5-5Z M8 11l2 2 M11 8l2 2 M14 5l2 2',
 tag:'M3.5 12.5V3.5h9l8 8-9 9-8-8Z M8 8.1h.01',
 palette:'M12 21a9 9 0 1 1 9-9c0 2.5-2 3.5-4 3.5h-2a1.8 1.8 0 0 0-1.3 3.1A1.5 1.5 0 0 1 12 21Z M7.5 11h.01 M10 7h.01 M15 7.5h.01',
 grid4:'M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M13 13h7v7h-7z',
 star:'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 17l-5.2 2.7 1-5.9-4.3-4.1 5.9-.8L12 3.5Z',
 more:'M5 12h.01 M12 12h.01 M19 12h.01',
 x:'M6 6l12 12 M18 6 6 18',
 keyboard:'M3 6.5h18v11H3z M7 10h.01 M11 10h.01 M15 10h.01 M7 14h10',
 file:'M6 3h8l4 4v14H6z M14 3v4h4',
 list:'M8 6h12 M8 12h12 M8 18h12 M4 6h.01 M4 12h.01 M4 18h.01',
 note:'M5 4h14v16H5z M8.5 9h7 M8.5 13h7 M8.5 17h4',
 link:'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1 M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
 target:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z M12 12h.01',
 walk:'M13 4.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z M9.5 21l2-6 2.5 2.5V21 M8 11l3-3.5 3 1 2 3.5 M11 7.5 10 13l4 2',
};
export type IconName=keyof typeof P;
export function Icon({name,size=18,className}:{name:string;size?:number;className?:string}){
 const d=P[name]||P.cube;
 return <svg className={'icon '+(className||'')} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d}/></svg>;
}
/** Brand mark: two leaves. */
export function BrandMark(){
 return <svg className="brand-mark" width="34" height="34" viewBox="0 0 34 34" aria-hidden><path d="M5 25C5 13 13 6 29 5c0 13-7 21-19 21-2 0-3.5-.3-5-1Z" fill="#e0a64a"/><path d="M5 25c6-7 12-11 20-16" stroke="#173029" strokeWidth="1.8" fill="none" strokeLinecap="round"/><path d="M3 29c2-2 4-3.5 6-4.5" stroke="#e0a64a" strokeWidth="2" strokeLinecap="round"/></svg>;
}
