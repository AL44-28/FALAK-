// Scalable game pieces. All paths and gradients are local to the board.
export const icons={
 game:'M8 6h8c3 0 4 2 5 6l1 5c.4 2-2 3-3.5 1.6L15 15H9l-3.5 3.6C4 20 1.5 19 2 17l1-5c1-4 2-6 5-6ZM6 11h4m-2-2v4m7-2h.1m2.8-2h.1',
 plus:'M5 12h14M12 5v14',minus:'M5 12h14',close:'M6 6l12 12M6 18 18 6',
 check:'m4 12 5 5L20 6',down:'m6 9 6 6 6-6',right:'m9 6 6 6-6 6',
 undo:'M4 9h10a6 6 0 0 1 0 12h-4M9 4 4 9l5 5',
 reset:'M3 10A9 9 0 1 1 5 18M3 4v6h6',
 dice:'M7 3h10q4 0 4 4v10q0 4-4 4H7q-4 0-4-4V7q0-4 4-4ZM7.5 7.5h.1m8.9 0h.1M12 12h.1m-4.6 4.5h.1m8.9 0h.1',
 info:'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0ZM12 11v5M12 7.5v.3',
 play:'M7 4 20 12 7 20Z',pause:'M7 5v14m10-14v14',
 expand:'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5',
 shrink:'M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5',
 settings:'M4 7h9m4 0h3M4 17h3m4 0h9M13 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0ZM7 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0Z',
 orbit:'M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM17 3C12 4 4 12 3 17c-1.2 5.5 5.8 4.5 11-1 6-6 8-12 5-13l-2 0Z',
 city:'M3 21V9h6V3h7v9h5v9H3ZM9 9v12m7-9v9m-4-14h1m-1 4h1m-1 4h1M2 21h20',
 beam:'M8 5a7 7 0 0 0 10 10ZM13 10l5-5m-2-2a5 5 0 0 1 5 5M9 16l-3 5h9l-2-4',
 trophy:'M6 4h12v4c0 4-2 7-6 7S6 12 6 8ZM6 6H2q0 7 6 7M18 6h4q0 7-6 7M12 15v5m-5 1h10',
 chart:'M4 20v-6m5 6V6m5 14V9m5 11V3',
 signal:'M4 18v2m5-7v7m5-12v12m5-17v17',
 layers:'m3 8 9-5 9 5-9 5ZM3 12l9 5 9-5M3 16l9 5 9-5',
 plusRing:'M12 3a9 9 0 1 1 0 18 9 9 0 1 1 0-18ZM8 12h8m-4-4v8',
};
export const icon=(name,size=18)=>`<svg class="wi-icon" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[name]}"/></svg>`;
export const star=(size=22)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><path d="m12 1.7 3.25 6.62 7.3 1.06-5.28 5.13 1.25 7.28L12 18.35l-6.52 3.44 1.25-7.28-5.28-5.13 7.3-1.06Z" fill="currentColor" stroke="currentColor" stroke-linejoin="round"/><path d="m12 2 3 6.7L12 12l-3-3.3-7 1 5 5 5-2.7Z" fill="#fff" opacity=".34"/></svg>`;
export const piece=kind=>`<svg viewBox="-55 -36 110 72" aria-hidden="true"><use href="#wi-${kind}" transform="rotate(${kind==='sat'?-21:0})"/></svg>`;
export const defs=`
<defs>
 <linearGradient id="wi-panel" x2=".45" y2="1"><stop stop-color="#8acbff"/><stop offset=".26" stop-color="#4886eb"/><stop offset=".72" stop-color="#2549ac"/><stop offset="1" stop-color="#142766"/></linearGradient>
 <linearGradient id="wi-hull" x2=".8" y2=".9"><stop stop-color="#fff"/><stop offset=".46" stop-color="#d0e3ff"/><stop offset=".54" stop-color="#879cc5"/><stop offset="1" stop-color="#4f5980"/></linearGradient>
 <linearGradient id="wi-foil" x2=".19" y2="1"><stop stop-color="#fff5ad"/><stop offset=".5" stop-color="#ffc65a"/><stop offset=".58" stop-color="#ee923d"/><stop offset="1" stop-color="#ac5420"/></linearGradient>
 <radialGradient id="wi-dish" cx=".3" cy=".3" r=".8"><stop stop-color="#637496"/><stop offset=".76" stop-color="#d5e7ff"/><stop offset="1" stop-color="white"/></radialGradient>
 <g id="wi-wing">
   <path d="M10-2H29v4H10" fill="url(#wi-hull)"/>
   <path d="M18-10h29V9l-3 3H16V-8Z" fill="#455990" stroke="#162d50" stroke-width="1.6"/>
   <rect x="17" y="-10.5" width="30" height="20" rx="1.3" fill="url(#wi-panel)" stroke="#bbdbff" stroke-width="1.35"/>
   <path d="M23-10V9M29-10V9M35-10V9M41-10V9M17-4h30M17 3h30" stroke="#bbdfff" stroke-width=".7" opacity=".88"/>
   <path d="M17-10h30v2H17" fill="white" opacity=".44"/>
 </g>
 <g id="wi-sat">
   <use href="#wi-wing"/><use href="#wi-wing" transform="scale(-1,1)"/>
   <g stroke="#232e4d" stroke-width="1.35" stroke-linejoin="round">
    <path fill="url(#wi-hull)" d="M-13-9-7-15H10L15-10V9L9 15H-8l-5-6Z"/>
    <path fill="url(#wi-foil)" d="M-12-8H8v21H-10l-2-3Z"/>
    <path fill="#657395" d="M8-8l6-3V9l-6 5Z"/>
    <path fill="none" stroke="#ffeca2" d="m-10-6 15 17m-14-1L5-6M-2-7v19"/>
    <path d="M-10-10h19l5-2" stroke="#fff" stroke-width="2"/>
    <path d="M-7 14v4H4v-4Z" fill="#8d9ebe"/>
   </g>
   <g transform="translate(0 -12) rotate(22)">
    <path d="M-12-2q2 13 12 13T12-2Z" fill="url(#wi-hull)" stroke="#697da6"/>
    <ellipse cy="-2" rx="12" ry="5" fill="url(#wi-dish)" stroke="#f4fcff" stroke-width="1.5"/>
    <path d="M0-1v-11" stroke="#a9c9eb" stroke-width="2.4"/>
    <circle cy="-12" r="2.5" fill="#ffca62" stroke="#ffd578"/>
   </g>
   <rect x="-9" y="15" width="16" height="3" rx="1" fill="#cde5ff"/>
   <circle cx="-1" cy="17" r="2" fill="#fff"/>
 </g>
 <radialGradient id="wi-head" cx=".32" cy=".2" r=".8"><stop stop-color="#efffff"/><stop offset=".2" stop-color="#adffeb"/><stop offset=".6" stop-color="#63e7c2"/><stop offset="1" stop-color="#259e90"/></radialGradient>
 <linearGradient id="wi-suit" x2=".55" y2="1"><stop stop-color="#b9fff6"/><stop offset=".45" stop-color="#55dbb3"/><stop offset="1" stop-color="#1b9486"/></linearGradient>
 <g id="wi-person"><path d="M-20 22q1-20 20-20t20 20c0 10-40 10-40 0" stroke="#113841" stroke-width="2" fill="url(#wi-suit)"/><circle cy="-10" r="14.5" stroke="#0f3940" stroke-width="2" fill="url(#wi-head)"/></g>
 <g id="wi-users">
  <g opacity=".85"><use href="#wi-person" transform="translate(-22 -7) scale(.76)"/><use href="#wi-person" transform="translate(22 -7) scale(.76)"/></g>
  <use href="#wi-person" transform="translate(0 5) scale(1.05)"/>
 </g>
 <linearGradient id="wi-terrain" x1=".2" x2=".82" y2="1">
  <stop stop-color="#2c7776"/><stop offset=".42" stop-color="#1c5260"/><stop offset=".76" stop-color="#153549"/><stop offset="1" stop-color="#154352"/>
 </linearGradient>
 <linearGradient id="wi-rock" x2="1" y2=".1"><stop stop-color="#0c2132"/><stop offset=".42" stop-color="#27616d"/><stop offset=".67" stop-color="#0b2538"/><stop offset="1" stop-color="#153949"/></linearGradient>
 <linearGradient id="wi-light" x2=".1" y2="1"><stop stop-color="#ebf8ef"/><stop offset="1" stop-color="#6bacc5"/></linearGradient>
 <radialGradient id="wi-glow"><stop stop-color="#86efde" stop-opacity=".58"/><stop offset="1" stop-color="#5af4d9" stop-opacity="0"/></radialGradient>
 <radialGradient id="wi-star"><stop stop-color="#e2eeff"/><stop offset=".18" stop-color="#add4ff"/><stop offset="1" stop-color="#6199ff" stop-opacity="0"/></radialGradient>
 <pattern id="wi-grid" width="34" height="20" patternUnits="userSpaceOnUse"><path d="M0 0 34 20M0 20 34 0" fill="none" stroke="#91eeec" stroke-opacity=".11" stroke-width=".75"/></pattern>
 <pattern id="wi-window" width="4" height="5" patternUnits="userSpaceOnUse"><rect width="2.4" height="2.5" fill="#ffdf96"/></pattern>
</defs>`;

export function random(seed){
  return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
}
// Finite relief and a clipped grid give the actual Saudi outline visible depth.
export const project=({lat,lon})=>[380+(lon-45.1)*22.9,302-(lat-24.25)*18.7];
export function land(geo){
  const ring=geo.features[0].geometry.coordinates[0];
  const path='M'+ring.map(([lon,lat])=>project({lon,lat}).map(n=>n.toFixed(1)).join(' ')).join('L')+'Z';
  const rand=random(312);
  let terrain='',lights='';
  for(let row=0;row<11;row++){
    let ridge='';
    for(let i=0;i<=28;i++){
      const x=i*21+96,y=127+row*34+12*Math.sin(i/2+row*.3)+Math.sin(i*.9+row)*9;
      ridge+=' '+x+','+y.toFixed(1);
      const up=10+rand()*21;
      terrain+='<path d="M'+x+' '+y.toFixed(1)+'l12 -'+up.toFixed(1)+' 12 '+(up+2).toFixed(1)+'Z" fill="'+(rand()>.45?'#98e9bf':'#060f27')+'" opacity="'+(.012+rand()*.06).toFixed(3)+'"/>';
    }
    terrain+='<polyline points="'+ridge+'" stroke="#86dfd6" fill="none" opacity=".13" stroke-width=".7"/>';
  }
  for(let i=0;i<520;i++){
    lights+='<circle cx="'+(130+500*rand()).toFixed(1)+'" cy="'+(140+320*rand()).toFixed(1)+'" r="'+(.35+rand()*.92).toFixed(1)+'" fill="'+(i%8?'#c5fff2':'#fff092')+'" opacity="'+(.13+rand()*.38).toFixed(2)+'"/>';
  }
  return `<defs><path id="wi-sa" d="${path}"/><clipPath id="wi-clip"><use href="#wi-sa"/></clipPath></defs>
  <use href="#wi-sa" transform="translate(0 26)" fill="#030a1b" opacity=".68" stroke="#051325" stroke-width="8"/>
  <use href="#wi-sa" transform="translate(0 18)" fill="#091b2c" stroke="#3c8794" stroke-opacity=".5" stroke-width="2"/>
  ${Array.from({length:13},(_,i)=>'<use href="#wi-sa" transform="translate(0 '+(14-i)+')" fill="url(#wi-rock)" stroke="#34788a" stroke-width=".25"/>').join('')}
  <use href="#wi-sa" fill="url(#wi-terrain)" stroke="#65baa9" stroke-width="6" stroke-opacity=".16"/>
  <g clip-path="url(#wi-clip)">${terrain}<rect x="110" y="135" width="535" height="340" fill="url(#wi-grid)"/>${lights}
  <path d="M169 242Q287 295 323 437M195 218Q315 275 352 463M217 208Q327 253 371 474" stroke="#90dbc3" opacity=".10" stroke-width="2" stroke-dasharray="1 4" fill="none"/>
  </g><use href="#wi-sa" stroke="#84e7ce" stroke-width="2" fill="none" stroke-linejoin="round"/>`;
}
function tower(x,y,w,h){
 return `<g transform="translate(${x} ${y})">
 <path d="M0 0v-${h}l${w} -3v${h}Z" fill="url(#wi-light)" stroke="#183856" stroke-width=".7"/>
 <path d="M${w} -3v-${h}l5 3v${h}Z" fill="#54829d"/>
 <rect x="1.5" y="-${h-1}" width="${w-2}" height="${h-3}" fill="url(#wi-window)"/></g>`;
}
const minaret=x=>`<g transform="translate(${x} 0)"><path fill="#e0f5fa" d="M-2 0v-22l2-9 2 9V0Z"/><path stroke="#f4c376" stroke-width="1.6" d="M-3-20h6m-6 4h6"/><circle cy="-31" r="1.5" fill="#ffd491"/></g>`;
export const buildings=[
 // Kingdom Centre and Al Faisaliah.
 tower(-22,0,7,19)+tower(9,-1,7,16)+`<path d="M-10 0-9-42H6L7 0Z" fill="url(#wi-light)" fill-rule="evenodd" stroke="#cef6fc" stroke-width="1.2"/>
 <path d="M-8-39H5Q2-24-1-24T-8-39" fill="#1c4757"/><path d="M6-42l5 4L12-3 7 0Z" fill="#668dab"/>
 <path d="M-9-5H6M-9-10H6M-9-15H6M-9-20H6" stroke="#57a9bc" stroke-width="1.6"/>
 <path d="M13 0l8-34 8 34Z" fill="url(#wi-light)"/><path d="M21 0v-30L29 0Z" fill="#567d99"/><path d="M21-31v-9" stroke="#ffd573" stroke-width="1.5"/><circle cx="21" cy="-19" r="3.4" fill="#ffc869"/>`,
 // The waterfront and Jeddah fountain.
 tower(-2,-2,7,16)+tower(9,1,8,23)+tower(19,1,6,12)+`<path d="M-29 0q15 5 31 0" stroke="#62d7fb" stroke-width="3" fill="none"/>
 <path d="M-14 0Q-16-37-24-13M-14 0Q-12-34-6-14M-14 0q-1-26-4-29" fill="none" stroke="#b7f7ff" stroke-width="2" stroke-linecap="round"/>`,
 // Madinah skyline.
 minaret(-20)+minaret(20)+minaret(12)+`<path d="M-18 0v-11H17V0Z" fill="#eee2bd"/><path d="M-16-10q6-12 12 0M5-10q5-11 10 0" fill="#d8f3fa"/>
 <path d="M-8-10Q-10-19 0-24 10-19 8-10Z" fill="#41cc8c" stroke="#b8ffe1" stroke-width="1.3"/><path d="M0-24v-5" stroke="#ffe48b" stroke-width="1.6"/><path d="M-15 0v-6m6 6v-6m6 6v-6m6 6v-6m6 6v-6m6 6v-6" stroke="#527686" stroke-width="3"/>`,
 // Dammam water tower.
 tower(-19,2,8,12)+tower(11,2,6,14)+`<path d="M-4 0-6-18-12-24H12L6-18 4 0Z" fill="url(#wi-light)"/>
 <path d="M2 0 3-18 10-23H0V0" fill="#567b98"/><ellipse cy="-25" rx="13" ry="5" fill="#d7eef7" stroke="#7bb8cb" stroke-width="1.6"/>
 <ellipse cy="-26" rx="9" ry="2.5" fill="#548eb1"/><path d="M0-26v-11" stroke="#eaf5ff" stroke-width="2"/><circle cy="-36" r="1.8" fill="#ffce6b"/>`,
 // Asir highlands and terraces.
 `<path d="M-30 0-11-29 8 0 16-21 32 0Z" fill="#5fb0a9"/><path d="M-11-29 8 0H-8L-15-10ZM16-21 32 0H20Z" fill="#2d7082"/><path d="M-18 0-2-22 21 0Z" fill="#9dd9b8"/>`+tower(-16,2,9,10)+tower(-3,2,10,15)+tower(10,3,8,9)
];
