import {packetWindowSeconds} from './packet-service.js?v=user-packets-1';

const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=name=>`<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const linkLabels={strong:'Strong',partial:'Partial',beam:'Beam only',other:'Other satellites',idle:'No link'};
export const directions=[['ul','Uplink'],['dl','Downlink']];

function cityDial(name,users){
 const marks=users.map(({id},i)=>`<path data-member="${esc(id)}" transform="rotate(${360*i/users.length} 50 50)" d="M50 3V10"/>`).join('');
 return `<button type="button" class="eh-city-gauge" data-service-region="${esc(name)}" aria-pressed="false">
   <strong>${esc(name)}</strong>
   <span class="eh-count-ring" aria-hidden="true">
    <svg viewBox="0 0 100 100" stroke-width="${users.length>25?4:4.8}" stroke-linecap="round">
     <circle cx="50" cy="50" r="35" stroke-width="1"/>${marks}
    </svg>
    <b data-city-count>—</b>
   </span>
   <small data-city-via></small>
  </button>`;
}

function cityCaption(name,{connected,strong,otherConnected,assigned}){
 if(connected && otherConnected)return ['mixed',`${connected} via ${name} · ${otherConnected} others`];
 if(connected){
  const quality=strong===connected?'strong':strong?'mixed':'partial';
  return [quality,'via '+name];
 }
 if(otherConnected)return ['other','via others'];
 return assigned?['beam','Beam only']:['idle','No link'];
}

function linkReading([key,label],prefix){
 const ul=key==='ul';
 const snrId=ul?'satUlSnr':'satDlSnr';
 const freqId=ul?'radioUL':'radioDL';
 const attr=id=>prefix==='mc'?'id="'+id+'"':'';

 return `<div class="eh-link-reading">
  <span class="eh-link-arrow">${icon('arrow')}</span>
  <span class="rf-direction">${label}</span>
  <div data-${prefix}="${key}-snr"><strong data-${prefix}="${key}-value" ${attr(snrId)}>—</strong><span data-${prefix}="${key}-unit" hidden> dB</span></div>
  <small data-${prefix}="${key}-freq" ${attr(freqId)}></small>
 </div>`;
}

export function linkPair(prefix){
 return '<div class="eh-link-pair">'+directions.map(direction=>linkReading(direction,prefix)).join('')+'</div>';
}
export function serviceRail(prefix,regions){
 return `<section class="eh-service-counts" aria-labelledby="${prefix}-service-title">
     <header class="eh-service-heading">
      <h3 id="${prefix}-service-title">
       <svg viewBox="-21 -21 42 42" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">
        <g transform="rotate(-34)">
         <rect x="-6" y="-8" width="12" height="16" rx="2"/><rect x="-19" y="-5" width="10" height="10" rx="1"/><rect x="9" y="-5" width="10" height="10" rx="1"/>
         <path d="M-14-5v10M14-5v10" stroke-width="1"/><path d="M-9 0h3M6 0h3M-4-11q4-4 8 0M0 8v6"/>
        </g>
       </svg>
       <span data-${prefix}="service-satellite"></span><small data-${prefix}="service-count"></small>
      </h3>
     </header>
     <div class="eh-city-gauges" data-${prefix}="service-regions">${regions.map(([name,users])=>cityDial(name,users)).join('')}</div>
    </section>
      <div class="eh-ring-key" aria-label="City status colors">${Object.keys(linkLabels).map(state=>`<span data-${prefix}="key-${state}" data-link="${state}" hidden></span>`).join('')}</div>`;
}
export function bindGauges(root){
 return Array.from(root.querySelectorAll('[data-service-region]'),button=>({
   button,count:button.querySelector('[data-city-count]'),via:button.querySelector('[data-city-via]'),
   marks:Array.from(button.querySelectorAll('[data-member]'))
  }));
}

// Original keeps the per-user expected RF classifications on its own map.
// Enhancement supplies its measured packet windows to the same renderer.
export function originalCoverage(snapshot,selected){
 const selectedUsers=snapshot.users.filter(u=>u.serving_index===selected);
 const userStates=snapshot.users.map(u=>{
  if(u.serving_index==null)return 'idle';
  if(u.serving_index!==selected)return 'other';
  return u.status==='Good'?'strong':'partial';
 });
 return {region:snapshot.region.name,total:userStates.length,assigned:selectedUsers.length,
   connected:selectedUsers.length,strong:userStates.filter(s=>s==='strong').length,
   otherConnected:userStates.filter(s=>s==='other').length,userStates};
}

export function paintGauges($,gauges,regions,selectedRegion,satellite,original=false){
  const name=$('service-satellite');if(name.textContent!==satellite.name)name.textContent=satellite.name;
  const active=new Set();
  let served=0,totalUsers=0;
  regions.forEach((city,i)=>{
   const {region,total,assigned,connected,strong,otherConnected,userStates}=city;
   const {button,count,via,marks}=gauges[i];
   const online=connected+otherConnected;
   served+=connected;totalUsers+=total;
   userStates.forEach((state,j)=>{
    active.add(state);
    if(marks[j].dataset.link!==state)marks[j].dataset.link=state;
   });
   const label=original?
    `View ${region} users. ${online} of ${total} with two-way RF. ${connected} via ${satellite.name}, ${otherConnected} via other satellites. ${strong} strong, ${connected-strong} weak.`:
    `View ${region} users. ${online} of ${total} connected. ${assigned} assigned to ${satellite.name}, ${connected} delivered two-way packets in the last ${packetWindowSeconds} seconds. ${strong} strong, ${connected-strong} partial. ${otherConnected} connected via other satellites.`;
   if(button.title!==label){
    count.textContent=online;
    const [quality,caption]=cityCaption(satellite.name,city);
    via.textContent=caption;via.dataset.link=quality;
    button.title=label;button.setAttribute('aria-label',label);
   }
   button.setAttribute('aria-pressed',String(region===selectedRegion));
  });
  const summary=$('service-count'),text=`${served} of ${totalUsers} users`;
  if(summary.textContent!==text)summary.textContent=text;
  for(const [state,label] of Object.entries(linkLabels)){
   const item=$('key-'+state);
   item.hidden=!active.has(state);
   const direct=state==='strong'||state==='partial';
   const title=original&&state==='partial'?'Weak':label;
   const caption=direct&&active.size<=2?title+' via '+satellite.name:title;
   if(item.textContent!==caption)item.textContent=caption;
  }
}
