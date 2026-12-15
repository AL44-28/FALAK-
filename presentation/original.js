import {originalData} from './original-data.js?v=baseline-1';

const fmt=v=>v.toLocaleString('en-US');
const pct=(part,total)=>part?(100*part/total).toFixed(2)+'%':'0%';
const elapsed=s=>Math.floor(s/60)+' min'+(s%60?' '+s%60+' s':'');
const clock=s=>[Math.floor(s/60),s%60].map(n=>String(n).padStart(2,'0')).join(':');
const sum=values=>values.reduce((a,b)=>a+b,0);
const traceIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3v17h18M6 14l4-6 4 4 7-8"/></svg>';
const backIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H4m6-6-6 6 6 6"/></svg>';
const downloadIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/></svg>';

// Periods are half-open, just like the original one-second service samples.
// Include both ends of the replay, including a user who never had service.
function longestGap(periods,duration){
 let start=0,best={start:0,end:0,seconds:0};
 for(const [next,end] of [...periods,[duration,duration]]){
  if(next-start>best.seconds)best={start,end:next,seconds:next-start};
  start=end;
 }
 return best;
}

export function originalStats({replay,report},samples=originalData){
 const {duration,geometryStep,minElevation,satellites,seed,epoch}=samples;
 const {users,window_s:window}=replay;
 const minutes=replay.original.minuteTotals,total=users*duration;
 const cities=samples.cities.map(c=>{
  const gap=longestGap(c.periods,duration),region=report.regions[c.name];
  if(gap.seconds!==region.original.longest_outage_s||region.users!==c.users)throw Error('City replay differs.');
  return {...c,gap,minimum:region.original.least_connected_s,total:c.users*duration};
 });
 const pooled=key=>sum(cities.map(c=>c[key]));
 const connected=pooled('connected'),visible=pooled('visible'),assigned=pooled('assigned');
 if(replay.packet_seed!==seed||replay.epoch!==epoch||duration!==replay.duration_s||minutes.length*60!==duration||
    connected!==sum(minutes)||pooled('users')!==users||connected>assigned||assigned>visible||visible>total)
   throw Error('Original replay differs from validation.');
 return {cities,minutes,total,users,connected,visible,assigned,satellites,window,geometryStep,seed,
  minElevation,duration,uptime:100*connected/total,minimum:report.original.least_connected_s,
  interrupted:users-replay.original.counts[0],longest:report.original.longest_outage_s};
}

function timeline(d){
 const x=i=>45+i*6.27,y=p=>270-3.95*p;
 const points=d.minutes.map((v,i)=>[x(i+.5),y(100*v/(60*d.users))]);
 const path=points.map(([u,v],i)=>(i?'L':'M')+u.toFixed(2)+' '+v.toFixed(2)).join('');
 const mean=y(d.uptime);
 const lines=[0,20,40,60].map(p=>`<path d="M45 ${y(p)}H672"/><text x="36" y="${y(p)+6}" text-anchor="end">${p}%</text>`).join('');
 const ticks=[0,20,40,60,80,100].map(t=>`<text x="${x(t)}" y="299" text-anchor="middle">${t}</text>`).join('');
 return `<div class="minute-plot">
  <svg viewBox="0 0 696 338" role="img" aria-label="Connected user time over 100 minutes, mean ${pct(d.connected,d.total)}">
   <defs><linearGradient id="minute-fill" x2="0" y2="1"><stop stop-color="#cc757b" stop-opacity=".46"/><stop offset="1" stop-color="#cc757b" stop-opacity=".04"/></linearGradient></defs>
   <g class="minute-grid">${lines}${ticks}<text x="359" y="333" text-anchor="middle">Replay time (min)</text></g>
   <path d="${path}V270H${x(.5)}Z" fill="url(#minute-fill)"/>
   <path d="${path}" fill="none" stroke="#df898d" stroke-width="3" stroke-linejoin="round"/>
   <path d="M45 ${mean}H672" stroke="#eff5ff" stroke-dasharray="6 6" stroke-width="1.7"/>
   <text x="667" y="${mean-10}" text-anchor="end" class="minute-mean">Mean ${pct(d.connected,d.total)}</text>
   <g class="minute-point" visibility="hidden"><path d="M0 33V270" stroke="#a4c6e4"/><circle r="5.5" fill="white" stroke="#bb686d" stroke-width="2"/></g>
  </svg>
  <input type="range" min="0" max="99" value="0" step="1" aria-label="Inspect one minute of connected time">
  <output hidden></output></div>`;
}

export function bindTimeline(el,stats){
 const node=el.querySelector('.minute-plot');
 if(!node)return;
 const input=node.querySelector('input'),out=node.querySelector('output'),point=node.querySelector('.minute-point');
 function show(i){
  input.value=i;
  const p=100*stats.minutes[i]/(60*stats.users);
  const value=`Min ${i+1} · ${p.toFixed(2)}%`;
  out.textContent=value;out.hidden=false;
  input.setAttribute('aria-valuetext',value);
  point.setAttribute('visibility','visible');
  point.setAttribute('transform',`translate(${45+(i+.5)*6.27} 0)`);
  point.querySelector('circle').setAttribute('cy',270-3.95*p);
 }
 function inspect(e){
  const r=input.getBoundingClientRect();
  show(Math.max(0,Math.min(99,Math.floor(100*(e.clientX-r.left)/r.width))));
 }
 function hide(){out.hidden=true;point.setAttribute('visibility','hidden')}
 input.oninput=()=>show(+input.value);
 input.onpointermove=inspect;input.onpointerdown=e=>{input.focus({preventScroll:true});inspect(e)};
 input.onpointerleave=e=>{if(e.pointerType==='mouse')hide()};
 input.onblur=hide;input.onfocus=()=>show(+input.value);
}

const stages=d=>[['Satellite in view',d.visible],['Eligible link assigned',d.assigned],['Two-way service',d.connected]];
function linkStages(d){
 return '<div class="link-stages">'+stages(d).map(([title,count],i)=>`
  <div><div class="stage-meta"><b>${title}</b><span>${fmt(count)} user-seconds</span><strong>${pct(count,d.total)}</strong></div>
  <div class="e-rail"><i style="--length:${100*count/d.total}%;--delay:${80*i}ms"></i></div></div>`).join('')+'</div>';
}

function cityUptime(d){
 return `<div class="uptime-cities">
  <div class="city-line unit-head"><span>City</span><span>0 – 100%</span><span>Mean</span><span>Lowest user</span></div>
  ${d.cities.map((c,i)=>`<div class="city-line"><b>${c.name}</b><div class="e-rail"><i style="--length:${100*c.connected/c.total}%;--delay:${55*i}ms"></i></div>
   <strong>${pct(c.connected,c.total)}</strong><span>${pct(c.minimum,d.duration)}</span></div>`).join('')}
 </div>`;
}
function outageTimeline(d){
 return `<div class="gap-cities">
  <div class="gap-line unit-head"><span>City / user</span><span class="gap-ticks"><span>0</span><span>25</span><span>50</span><span>75</span><span>100 min</span></span><span>Duration</span></div>
  ${d.cities.map(({name,traceId,gap},i)=>`<div class="gap-line" title="${name} · ${clock(gap.start)} to ${clock(gap.end)}">
   <div><b>${name}</b><small>${traceId}</small></div>
   <div class="e-rail"><i style="left:${gap.start/d.duration*100}%;--length:${gap.seconds/d.duration*100}%;--delay:${55*i}ms"></i></div>
   <strong>${elapsed(gap.seconds)}</strong></div>`).join('')}
 </div>`;
}

export function evidencePlots(d){
 const worst=d.cities.find(c=>c.connected===0);
 return [
  {tab:'Uptime',title:'Connected time by minute',render:timeline,
   caption:`Users were online for ${fmt(d.connected)} of ${fmt(d.total)} user-seconds.`,
   note:'Each minute covers 100 users × 60 seconds.',
   table:[['minute','connected_user_seconds','total_user_seconds','uptime_percent'],
    ...d.minutes.map((v,i)=>[i+1,v,d.users*60,100*v/(d.users*60)])]},
  {tab:'Visibility',title:'From visibility to service',render:linkStages,
   caption:`Service requires an assigned link and a two-way exchange within ${d.window} seconds.`,
   note:`${fmt(d.total)} user-seconds · Minimum elevation ${d.minElevation}° · Geometry every ${d.geometryStep} s`,
   table:[['stage','user_seconds','total_user_seconds','percent','minimum_elevation_deg','geometry_step_s','packet_window_s'],
    ...stages(d).map(([name,n])=>[name,n,d.total,100*n/d.total,d.minElevation,d.geometryStep,d.window])]},
  {tab:'Cities',title:'Uptime by city',render:cityUptime,
   caption:worst?`All ${worst.users} users in ${worst.name} were offline for the full ${d.duration/60} minutes.`:'Compare each city’s mean with its least-connected user.',
   note:'The mean includes every user in the city.',
   table:[['city','users','visible_user_seconds','assigned_user_seconds','connected_user_seconds','total_user_seconds','mean_uptime_percent','least_connected_s','least_uptime_percent'],
    ...d.cities.map(c=>[c.name,c.users,c.visible,c.assigned,c.connected,c.total,100*c.connected/c.total,c.minimum,100*c.minimum/d.duration])]},
  {tab:'Outages',title:'Longest outage by city',render:outageTimeline,
   caption:`${d.interrupted} of ${d.users} users experienced at least one outage.`,
   note:'Each bar shows the start and end of the longest gap in that city.',
   table:[['city','user','outage_start_s','outage_end_exclusive_s','duration_s','replay_duration_s','users_with_outages_all_cities','connected_intervals_s'],
    ...d.cities.map(c=>[c.name,c.traceId,c.gap.start,c.gap.end,c.gap.seconds,d.duration,d.interrupted,c.periods.map(([a,b])=>a+'-'+b).join(' ')])]}
 ];
}

export function limitations(d,plots,part){
 const plot=plots[part-1];
 const pressed=i=>'data-evidence="'+i+'" aria-pressed="'+(part===i)+'"';
 const action=part?backIcon+'Back to map':traceIcon+'View plots';
 const limit=`<div class="overline">Original &nbsp; / &nbsp; Coverage</div>
  <h3>Time connected</h3>
  <button class="big rose" ${pressed(1)} aria-label="Open connected time by minute"><span class="measure">${d.uptime.toFixed(2)}</span>%</button>
  <div class="subtle">Average across all ${d.users} users</div>
  <p class="sub">Users had a satellite in view <button class="inline-proof" ${pressed(2)} aria-label="Open visibility and service plot, ${pct(d.visible,d.total)} visible">${pct(d.visible,d.total)}</button> of the time. Every user experienced an outage.</p>
  <div class="numbers">
   <button class="stat" ${pressed(3)} aria-label="Open minimum uptime by city"><b>${pct(d.minimum,d.duration)}</b><small>Minimum uptime ${traceIcon}</small></button>
   <button class="stat" ${pressed(4)} aria-label="Open longest outage by city"><b>${d.longest/60} min</b><small>Longest outage ${traceIcon}</small></button>
  </div>
  <button class="evidence-open" data-evidence="${part?0:1}">${action}</button>`;
 if(!plot)return ['limits','<div class="wrap">'+limit+'</div>'];
 const [header,...body]=plot.table;
 const rows=[[...header,'system','satellites','replay_users','replay_seconds','packet_seed'],
  ...body.map(row=>[...row,'Original',d.satellites,d.users,d.duration,d.seed])];
 const csv=encodeURIComponent(rows.map(row=>row.join(',')).join('\r\n')+'\r\n');
 const graphic=`<section class="graphic evidence" aria-label="Original system plots">
  <div class="e-mobile"><span>Original replay</span><button data-evidence="0">${backIcon}Map</button></div>
  <div class="e-controls" role="group" aria-label="Original system plots">${plots.map((p,i)=>`<button ${pressed(i+1)}>${p.tab}</button>`).join('')}</div>
  <div class="chartHead"><h4>${plot.title}</h4><p class="sub">${plot.caption}</p></div>
  <div class="e-chart">${plot.render(d)}</div>
  <p class="e-note">${plot.note}</p>
  <div class="e-source"><span>FALAK replay · ${d.satellites} satellites · ${d.duration/60} min · Seed ${d.seed}</span>
   <a download="FALAK_Original_${plot.tab}.csv" href="data:text/csv;charset=utf-8,${csv}" aria-label="Download ${plot.tab} data as CSV">${downloadIcon} CSV</a></div>
 </section>`;
 return ['limits has-evidence','<div class="wrap">'+limit+'</div>'+graphic];
}
