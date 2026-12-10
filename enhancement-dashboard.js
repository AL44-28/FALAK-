import {ecef} from './simulation.js?v=saudi-shell-2';
import {comparisonPasses,renderPassComparison} from './saudi-pass-view.js?v=saudi-800-1';
import {regionTrackingLink} from './pass-tracking.js?v=saudi-shell-2';
import {snrLabel} from './directional-radio.js';
import {BeamReplay, saudiClock} from './enhancement-replay.js?v=time-passes-1';
import {createScene} from './scene.js?v=saudi-800-1';
import {createScope} from './scope.js';
import {saveText} from './probability-plots.js';
import {makeSceneSimulation} from './enhancement-model.js?v=saudi-shell-2';

const AMBER='#F1C66E',GREEN='#75E4AE',BLUE='#74ACFF',RED='#FF7288';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number=(value,d=1)=>value!=null&&Number.isFinite(Number(value))?Number(value).toLocaleString('en',{maximumFractionDigits:d}):'—';
const clock=s=>[Math.floor(s/3600),Math.floor(s/60)%60,Math.floor(s)%60].map(v=>String(v).padStart(2,'0')).join(':');
const mean=values=>values.length?values.reduce((a,b)=>a+b,0)/values.length:NaN;
const icon=name=>`<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const csv=rows=>{if(!rows.length)return '';const keys=[...new Set(rows.flatMap(row=>Object.keys(row)))],cell=v=>'"'+String(v??'').replaceAll('"','""')+'"';return [keys.map(cell).join(','),...rows.map(row=>keys.map(key=>cell(row[key])).join(','))].join('\n')+'\n'};

/** Separate geometric experiment. It never changes Mission Control. */
export class EnhancementDashboard{
 constructor(host,{onError=()=>{}}={}){
  this.host=host;this.onError=onError;this.visible=false;this.sequence=0;this.selectBestOnNextUpdate=true;
  this.state={day:1,region:'Madinah',user:null,sat:0,time:0,speed:100,play:false};
  this.host.classList.add('enhancement-page');this.last=performance.now();
 }
 $(name){return this.host.querySelector('[data-eh="'+name+'"]')}
 async init(){
  this.host.innerHTML='<div class="eh-loading" role="status"><span class="eh-loading-dot"></span>Loading Enhancement FALAK…</div>';
  try{
   this.data=await BeamReplay.load();this.manifest=this.data.manifest;this.build();await this.loadWindow();
  }catch(error){this.dispose();throw error}
  return this;
 }
 build(){
  this.host.innerHTML=`
   <header class="mission-heading"><div><h1><span class="enhancement-star" aria-hidden="true">★</span> Enhancement FALAK<span class="heading-dot">.</span></h1>
     <dl class="fleet-totals" aria-label="Enhanced constellation"><div><dd>${this.manifest.satellites.length}</dd><dt>satellites</dt></div><div><dd>${this.manifest.beams_per_satellite}</dd><dt>beams / satellite</dt></div><div><dd>5</dd><dt>regions</dt></div><div><dd>100</dd><dt>users</dt></div></dl></div>
   </header>
   <a class="mission-action" href="./timing.html?v=tv1" style="display:inline-block;margin:0 0 1rem">Time-varying coverage · 5 regions</a>
   <div class="eh-filterbar" aria-label="Enhancement selection">
    <label>Region<select data-eh="region" aria-label="Enhancement region"></select></label>
    <label>Elapsed interval<select data-eh="period" aria-label="Jump to three-hour interval">${Array.from({length:8},(_,i)=>`<option value="${i}">${String(i*3).padStart(2,'0')}:00–${String(i*3+3).padStart(2,'0')}:00</option>`).join('')}</select></label>

   </div>
   <div class="eh-workspace">
    <section class="eh-globe-card"><div class="eh-globe-top"><div><h2>Saudi orbital passes</h2><span class="shell-facts">${number(this.manifest.satellites[0].altitude_km,0)} km shell · 2 orbits · ${this.manifest.satellites[0].inclination_deg}° inclination</span></div><div class="globe-actions"><button data-eh="overflight" title="Jump to a direct Saudi overflight by the selected satellite">Show Saudi overflight</button><button data-eh="home" title="Saudi Arabia overview">${icon('globe')} Overview</button></div></div><div id="enhancementEarth" class="eh-earth" aria-label="Enhanced constellation from recorded trajectories"></div><div class="eh-scene-caption"><strong data-eh="overhead">—</strong><span data-eh="visible">—</span><small data-eh="tracking">—</small></div><div class="handover-status" aria-live="off"><span>Scheduled regional beam</span><strong data-eh="serving">—</strong><small data-eh="takeover"></small></div><div class="eh-visible-now"><span data-eh="visible-label">Visible now</span><div data-eh="candidates" aria-label="Satellites with beam access"></div></div><div class="eh-satellites" data-eh="legend" aria-label="Enhanced satellites"></div><div class="eh-stage-loading" data-eh="loading" role="status">Loading recorded trajectories…</div></section>
    <aside class="eh-sidebar">
     <section class="eh-user-card"><div class="eh-card-heading"><h2>Users</h2><span data-eh="regional-count">—</span></div><div data-eh="map" class="eh-user-map" aria-label="Regional user connection status"></div><div class="eh-map-key"><span><i style="background:${GREEN}"></i><b data-eh="connected-now">—</b> Two-way RF</span><span><i style="background:${AMBER}"></i><b data-eh="covered-now">—</b> Beam only</span><span><i style="background:${RED}"></i><b data-eh="uncovered-now">—</b> No beam</span></div><div class="eh-user-readout" data-eh="user-readout" hidden></div></section>
     <section class="eh-craft-card"><div class="eh-craft-access"><span data-eh="selected-status">—</span><button data-eh="best" title="Inspect the best eligible satellite for the current selection">Best eligible</button></div><div class="eh-craft-picker"><button data-eh="previous" aria-label="Previous enhanced satellite">‹</button><select data-eh="satellite" aria-label="Enhanced satellite"></select><button data-eh="next" aria-label="Next enhanced satellite">›</button></div><div id="enhancementScope" class="eh-craft-scope" aria-label="Selected enhanced satellite model"></div><div class="eh-facts"><div><span>Orbital speed</span><strong data-eh="velocity">—</strong></div><div><span>Inclination</span><strong data-eh="inclination">—</strong></div><div><span data-eh="elevation-label">Peak elevation</span><strong data-eh="elevation">—</strong></div></div><div class="eh-position" data-eh="position">—</div>
       <div class="eh-rf"><small data-eh="rf-reference"></small><div><span>Uplink <small data-eh="ul-freq"></small></span><strong data-eh="ul-snr">—</strong></div><div><span>Downlink <small data-eh="dl-freq"></small></span><strong data-eh="dl-snr">—</strong></div></div>
       <div class="eh-pass-controls"><span data-eh="pass-count"></span><button data-eh="entry">Show scheduled entry</button><button data-eh="gap">Show gap filled</button><small data-eh="event-clock"></small></div></section>
    </aside>
   </div>
   <section class="saudi-pass-map" data-eh="pass-map"><svg viewBox="0 0 430 270" role="img" aria-label="Two recorded ground tracks across Saudi Arabia"></svg><div><h2>Saudi ground tracks</h2><p>Entry over Saudi land · simulation time</p><div class="pass-examples"></div><p data-eh="grid-summary"></p><p data-eh="region-day"></p><button data-eh="sweep">Show next national beam</button><small data-eh="sweep-status"></small></div></section>
   <div class="eh-playback" aria-label="Enhancement playback"><button data-eh="reset" title="Reset day">${icon('reset')}</button><button data-eh="play" class="eh-play" aria-label="Play enhancement">${icon('play')}<span>Play</span></button><output data-eh="time">00:00:00</output><input data-eh="timeline" aria-label="Enhancement time" type="range" min="0" max="86398" step="2" value="0"><small data-eh="end">23:59:58</small><select data-eh="speed" aria-label="Enhancement speed">${[25,50,100,200,400].map(v=>`<option value="${v}" ${v===100?'selected':''}>${v}×</option>`).join('')}</select></div>
   <footer class="eh-source"><span data-eh="source-day"></span><span>Playback time since mission start</span><button class="mission-action" data-eh="schedule-download">Download handover schedule</button></footer>
`;
  const regions=this.regionNames();
  if(!regions.includes(this.state.region))this.state.region=regions[0];
  this.$('region').innerHTML=regions.map(name=>`<option>${esc(name)}</option>`).join('');this.$('region').value=this.state.region;
  const planes=[...new Set(this.data.satellites.map(s=>s.plane))];
  this.$('legend').innerHTML=planes.map(plane=>{
   const members=this.data.satellites.filter(s=>s.plane===plane);
   const buttons=members.map(s=>`<button type="button" data-satellite="${s.index}" aria-pressed="false">${esc(s.name)}</button>`).join('');
   return `<div class="orbit-members" style="--eh-orbit:${members[0].orbit_color}"><strong><i></i>Orbit ${plane+1} · ${members.length} satellites</strong><div>${buttons}</div></div>`;
  }).join('');
  this.$('satellite').innerHTML=this.manifest.satellites.map((s,i)=>`<option value="${i}">${esc(s.name)}</option>`).join('');
  this.bind();
 }
 regionNames(){return this.manifest.regions.map(r=>typeof r==='string'?r:r.name)}
 bind(){
  for(const kind of ['overflight','entry','gap'])this.$(kind).onclick=()=>this.jumpEvent(kind);
  this.$('legend').onclick=e=>{const button=e.target.closest('button[data-satellite]');if(button)this.selectSatellite(+button.dataset.satellite)};
  this.$('region').onchange=e=>this.selectRegion(e.target.value);
  this.$('period').onchange=e=>{const start=+e.target.value*10800;this.pause();this.state.time=start;this.selectBestOnNextUpdate=true;this.update()};
  this.$('satellite').onchange=e=>this.selectSatellite(+e.target.value);
  this.$('previous').onclick=()=>this.selectSatellite(this.state.sat-1);this.$('next').onclick=()=>this.selectSatellite(this.state.sat+1);
  this.$('best').onclick=()=>{this.pause();this.selectBestOnNextUpdate=true;this.update()};
  this.$('home').onclick=()=>this.scene?.home();this.$('reset').onclick=()=>{this.pause();this.state.time=0;this.update()};
  this.$('play').onclick=()=>{if(!this.sim)return;if(this.state.time>=this.sim.replayDuration)this.state.time=0;this.frame=null;this.state.play=!this.state.play;this.last=performance.now();this.playback();if(this.state.play)this.startAnimation()};
  this.$('timeline').oninput=e=>{const time=+e.target.value;this.pause();this.state.time=time;this.update()};this.$('speed').onchange=e=>{this.state.speed=+e.target.value;this.last=performance.now()};
  this.$('schedule-download').onclick=()=>{
   const rows=Object.entries(this.manifest.service).flatMap(([region,entries])=>entries.map(e=>({
    region,pass_basis:e.basis,satellite:this.manifest.satellites[e.satellite]?.name??'Gap',added:this.manifest.satellites[e.satellite]?.added??false,
    rise_ksa:saudiClock(this.manifest,e.rise),entry_ksa:saudiClock(this.manifest,e.start),end_ksa:saudiClock(this.manifest,e.end),
    start_s:e.start,end_s:e.end,previous_mu_plus_sigma_ksa:saudiClock(this.manifest,e.previous_trigger)
   })));
   saveText('FALAK_regional_handovers.csv',csv(rows),'text/csv;charset=utf-8');
  };
 }
 async loadWindow(){
  this.pause();const sequence=++this.sequence;this.loading=true;this.$('loading').hidden=false;this.$('loading').textContent='Loading recorded trajectories…';this.controlsDisabled(true);
  try{
   const data=await this.data.loadDay(this.state.day);if(sequence!==this.sequence)return;
   this.dayData=data;this.sim=makeSceneSimulation(this.manifest,data,null);
   const passes=comparisonPasses(this.data);
   const mid=pass=>pass.start+2*Math.floor((pass.end-pass.start)/4);
   const jump=pass=>{
    this.pause();this.state.time=mid(pass);this.state.sat=pass.index;this.state.user=null;
    this.selectBestOnNextUpdate=false;this.update();this.scene?.home();
   };
   const opening=passes.find(p=>p.plane===1)??passes[0];
   if(opening){this.state.time=mid(opening);this.state.sat=opening.index;this.selectBestOnNextUpdate=false}
   this.markSweep=renderPassComparison(this.$('pass-map'),this.data,passes,jump);
   const grid=this.data.audit.grid;
   this.$('grid-summary').textContent=`${grid.ever_in_all_scheduled_beams.toLocaleString('en')} of ${grid.points.toLocaleString('en')} sampled land points reached by a scheduled beam at least once in 24 h.`;
   this.$('sweep').onclick=()=>{
    const sweeps=this.manifest.national_sweeps;
    const current=sweeps.findIndex(s=>s.start===this.state.time&&s.satellite===this.state.sat);
    const next=current>=0?sweeps[(current+1)%sweeps.length]:sweeps.find(s=>s.start>this.state.time)||sweeps[0];
    if(next){this.pause();this.state.time=next.start;this.state.sat=next.satellite;this.state.user=null;this.selectBestOnNextUpdate=false;this.update();this.scene?.home()}
   };
   this.scene?.dispose();this.scope?.dispose();this.scene=null;this.scope=null;
   const handlers={sat:i=>this.selectSatellite(i),region:i=>this.selectRegion(this.sim.meta.regions[i].name),user:id=>this.selectUser(id)};
   const [scene,scope]=await Promise.all([createScene('enhancementEarth',this.sim.meta,handlers,this.sim),createScope('enhancementScope',this.sim.meta,this.sim)]);
   if(sequence!==this.sequence){scene.dispose();scope.dispose();return}
   this.scene=scene;this.scope=scope;this.$('timeline').max=this.sim.replayDuration;this.$('end').textContent=clock(this.sim.replayDuration);
   this.$('source-day').textContent=`00:00:00 – ${clock(this.sim.replayDuration)}`;
   this.loading=false;this.$('loading').hidden=true;this.controlsDisabled(false);this.update();this.resize();
  }catch(error){if(sequence===this.sequence){this.loading=true;this.controlsDisabled(true)}throw error}
 }
 controlsDisabled(disabled){for(const element of this.host.querySelectorAll('select,button,input'))element.disabled=disabled}
 selectSatellite(index){if(!this.sim)return;this.pause();this.selectBestOnNextUpdate=false;this.state.sat=(index+this.manifest.satellites.length)%this.manifest.satellites.length;this.$('satellite').value=this.state.sat;this.update()}
 selectRegion(name){this.pause();this.state.region=name;this.$('region').value=name;this.state.user=null;this.selectBestOnNextUpdate=true;this.update()}
 selectUser(id){this.pause();this.state.user=id;this.selectBestOnNextUpdate=true;this.update()}
 jumpEvent(kind){
  const s=this.state.sat,region=this.state.region,audit=this.data.audit.satellites[s];
  const t=this.state.time,entries=this.manifest.service[region];
  let time,selected=null;
  if(kind==='entry'){
   const choices=entries.filter(e=>e.satellite===s&&e.start>=0&&e.start<86400);
   time=(choices.find(e=>e.start>t)||choices[0])?.start;
  }else if(kind==='overflight'){
   const midpoints=audit.overflights.map(([a,b])=>a+2*Math.floor((b-a)/4));
   time=midpoints.find(point=>point>t)??midpoints[0];
  }else{
   time=audit.region_gaps[region]?.sample;
   if(time!=null){
    const sample=this.data.snapshot(time,region,s);
    selected=sample.users.find(u=>u.assigned===s&&(s<this.manifest.original_count?u.visible_satellites.length===1:u.visible_satellites.every(i=>i>=this.manifest.original_count)))?.id;
   }
  }
  if(time==null)return;
  this.pause();this.state.time=time;this.state.user=selected;this.selectBestOnNextUpdate=false;this.update();if(kind==='overflight')this.scene?.home();
 }
 update(){
  if(this.loading||!this.sim||!this.dayData||!this.scene)return;
  const within=this.state.time;
  let snapshot=this.data.snapshot(within,this.state.region,this.state.sat),u=snapshot.users.find(v=>v.id===this.state.user);
  if(this.selectBestOnNextUpdate){
   this.selectBestOnNextUpdate=false;
   const best=u?u.best_satellite_index:snapshot.satellites.reduce((best,s)=>s.access_users>(best?.access_users||0)?s:best,null)?.index;
   if(best>=0){this.state.sat=best;this.$('satellite').value=this.state.sat;snapshot=this.data.snapshot(within,this.state.region,this.state.sat);u=snapshot.users.find(v=>v.id===this.state.user)}
  }
  const regionIndex=this.sim.meta.regions.findIndex(r=>r.name===this.state.region), region=this.sim.meta.regions[regionIndex];
  const overhead=this.data.overflightsAt(snapshot.time_s);
  const inBeam=u?.visible_satellites??snapshot.satellites.filter(s=>s.access_users>0).map(s=>s.index);
  snapshot.ground_tracks=this.data.groundTrails(snapshot,overhead);
  snapshot.geometric_links=u?this.data.links(snapshot,u):regionTrackingLink(snapshot,region,this.data.centers.get(region.name),
   {minElevation:this.manifest.elevation_threshold_deg,beamwidth:this.manifest.beamwidth_deg},[this.state.sat,snapshot.serving]);
  const sweeps=(this.manifest.national_sweeps??[]).filter(s=>s.start<=snapshot.time_s&&snapshot.time_s<s.end);
  const sweep=sweeps.find(s=>s.satellite===this.state.sat)??sweeps[0];
  snapshot.national_links=sweeps.map(s=>({satellite_index:s.satellite,target_xyz_km:ecef(s.lat,s.lon),color:'#FFCE72'}));
  this.markSweep?.(sweep);
  this.$('sweep-status').textContent=sweep?`National beam · ${this.manifest.satellites[sweep.satellite].name} · ${sweep.lat.toFixed(2)}° N, ${sweep.lon.toFixed(2)}° E · ${sweep.city_beams} city beams + 1 national beam`:'';
  this.snapshot=snapshot;
  const state={sat:this.state.sat,region:regionIndex,user:this.state.user,page:'enhancement',showOrbits:true,showLinks:false,
   highlightSatellites:[...new Set([...inBeam,...overhead.map(pass=>pass.index)])]};
  this.scene.update({...snapshot,time_s:this.state.time},null,state);this.scope.update({...snapshot,time_s:this.state.time},state);
  const s=snapshot.satellites[this.state.sat];
  this.$('velocity').textContent=number(s.velocity_km_s,3)+' km/s';this.$('inclination').textContent=number(s.inclination_deg,1)+'°';
  this.$('elevation-label').textContent=u?'Elevation':'Peak elevation';
  const angle=u?u.selected_satellite_elevation_deg:Math.max(...snapshot.users.map(person=>person.selected_satellite_elevation_deg));
  this.$('elevation').textContent=number(angle,1)+'°';
  const inView=u?u.selected_satellite_visible:s.access_users>0;
  this.$('selected-status').textContent=u?(inView?'Beam eligible · ':'Outside beam · ')+u.id:`${s.access_users} of ${snapshot.users.length} users in beam`;
  this.$('selected-status').style.color=inView?BLUE:RED;this.$('best').disabled=!inBeam.length;
  const daily=this.data.audit?.regions[this.state.region];
  if(daily){
   const total=daily.users*86400;
   this.$('region-day').textContent=`${this.state.region} · daily average per user: ${(100*(1-daily.uncovered_user_seconds/total)).toFixed(1)}% beam access · ${(100*daily.rf_passing_user_seconds/total).toFixed(1)}% two-way RF. Longest time without a beam: ${clock(daily.longest_new_gap_s)}.`;
  }
  this.$('position').textContent=`${number(Math.abs(s.lat),2)}° ${s.lat>=0?'N':'S'} / ${number(Math.abs(s.lon),2)}° ${s.lon>=0?'E':'W'}`;
  this.$('satellite').value=String(this.state.sat);
  this.$('overhead').textContent='Over Saudi Arabia · '+(overhead.map(pass=>snapshot.satellites[pass.index].name).join(', ')||'None');
  const track=snapshot.geometric_links[0];
  this.$('tracking').textContent=track?`Dashed tracking line · ${snapshot.satellites[track.satellite_index].name} → ${u?.id??region.name}`:'No tracking line in view';
  this.$('visible').textContent=`${this.state.region} · ${snapshot.satellites.filter(v=>v.access_users>0).length} satellites with beam access`;
  this.$('regional-count').textContent=`${snapshot.users.length} users`;this.$('connected-now').textContent=snapshot.counts.connected;this.$('covered-now').textContent=snapshot.counts.beamOnly;this.$('uncovered-now').textContent=snapshot.counts.uncovered;
  this.$('user-readout').hidden=!u;
  if(u){
   const link=u.assignedRadio,assigned=snapshot.satellites[u.assigned];
   const reason=!assigned?'No eligible beam':link?.connected?'Two-way link available':'Below the two-way SNR threshold';
   const metric=direction=>direction?`${snrLabel(direction)} · BER ${direction.ber.toExponential(2)} · ${direction.goodput.toFixed(1)} bit/s`:'—';
   this.$('user-readout').innerHTML=`<strong>${esc(u.id)} · ${esc(reason)}</strong><div>Assigned beam · ${esc(assigned?.name??'None')}</div><div>Uplink · ${metric(link?.ul)}</div><div>Downlink · ${metric(link?.dl)}</div>${link?`<div>${number(link.range,1)} km · ${number(link.elevation,1)}° elevation</div>`:''}`;
  }
  const reference=u??snapshot.users.reduce((best,v)=>v.inspectedRadio&&(!best||v.inspectedRadio.elevation>best.inspectedRadio.elevation)?v:best,null);
  const radio=this.data.radio,link=reference?.inspectedRadio;
  this.$('rf-reference').textContent=reference?`Modelled SNR · ${reference.id}${u?'':' · highest eligible elevation'}`:'Modelled SNR · no eligible user';
  this.$('ul-freq').textContent=radio?(radio.ul_hz/1e9).toFixed(3)+' GHz':'';
  this.$('dl-freq').textContent=radio?(radio.dl_hz/1e9).toFixed(3)+' GHz':'';
  this.$('ul-snr').textContent=snrLabel(link?.ul);this.$('dl-snr').textContent=snrLabel(link?.dl);
  const audit=this.data.audit?.satellites[this.state.sat];
  if(audit){
   const visits=audit.overflights;
   const overhead=visits.some(([a,b])=>a<=within&&within<b);
   this.$('pass-count').textContent=`${overhead?'Over Saudi Arabia now · ':''}${visits.length} Saudi overflights today`;
   this.$('overflight').disabled=!visits.length;
   this.$('entry').disabled=!this.manifest.service[this.state.region].some(e=>e.satellite===this.state.sat&&e.start>=0&&e.start<86400);
   this.$('gap').disabled=!audit.region_gaps[this.state.region];
   this.$('event-clock').textContent=saudiClock(this.manifest,snapshot.time_s)+' KSA · '+this.state.region;
  }
  const serving=snapshot.satellites[snapshot.serving];
  this.$('serving').textContent=serving?serving.name+(serving.added?' · added':''):'No regional beam';
  this.$('takeover').textContent=serving?(snapshot.entry.basis==='two_way'?'RF window opens ':'Beam visible ')+saudiClock(this.manifest,snapshot.entry.rise)+' · Took over '+saudiClock(this.manifest,snapshot.entry.start)+' KSA':'';
  this.renderCandidates(u,snapshot);
  this.$('satellite').style.color=s.orbit_color||s.color||BLUE;
  for(const button of this.$('legend').querySelectorAll('button'))button.setAttribute('aria-pressed',String(+button.dataset.satellite===this.state.sat));
  this.drawUsers(snapshot.users);this.playback();
 }
 renderCandidates(user,snapshot){
  this.$('visible-label').textContent=`Beam eligible · ${user?user.id:this.state.region}`;
  const visible=user
   ?user.visible_satellites.map(index=>({sat:snapshot.satellites[index],value:user.elevations_deg[index]})).sort((a,b)=>b.value-a.value)
   :snapshot.satellites.filter(sat=>sat.access_users>0).map(sat=>({sat,value:sat.access_users})).sort((a,b)=>b.value-a.value);
  const label=value=>user?number(value,1)+'°':value+(value===1?' user':' users');
  this.$('candidates').innerHTML=visible.length?visible.map(({sat,value})=>`<button data-visible-satellite="${sat.index}" aria-pressed="${sat.index===this.state.sat}" title="Inspect ${esc(sat.name)} · ${label(value)}" style="--eh-orbit:${sat.orbit_color||sat.color||BLUE}"><i></i><strong>${esc(sat.name)}</strong><span>${label(value)}</span></button>`).join(''):'<small>No eligible satellite</small>';
  for(const button of this.$('candidates').querySelectorAll('button'))button.onclick=()=>this.selectSatellite(+button.dataset.visibleSatellite);
 }
 drawUsers(users){
  const lat=mean(users.map(u=>u.lat)),lon=mean(users.map(u=>u.lon)),points=users.map(u=>({...u,x:(u.lon-lon)*111.195*Math.cos(lat*Math.PI/180),y:(u.lat-lat)*111.195}));
  const maxX=Math.max(...points.map(u=>Math.abs(u.x)),.1),maxY=Math.max(...points.map(u=>Math.abs(u.y)),.1),scale=Math.min(134/maxX,57/maxY),cx=180,cy=95;
  let svg='<svg viewBox="0 0 360 190" role="group" aria-label="'+esc(this.state.region)+' users; green means two-way RF, amber means beam only, red means no beam">';
  for(let i=0;i<5;i++)svg+=`<path d="M${44+i*68} 28V159 M44 ${28+i*32.75}H316" stroke="#8298aa15" fill="none"/>`;
  svg+='<text x="330" y="25" fill="#8394AF" font-size="10">N ↑</text>';
  for(const u of points){const x=cx+u.x*scale,y=cy-u.y*scale,color=u.assignedRadio?.connected?GREEN:u.visible?AMBER:RED,status=u.assignedRadio?.connected?'two-way RF connected':u.visible?'beam only, no two-way RF':'no beam',selected=u.id===this.state.user;svg+=`<g data-user="${esc(u.id)}" role="button" tabindex="0" aria-label="${esc(u.id)}, ${status}" transform="translate(${x},${y})" class="eh-person">${selected?`<circle r="13" fill="${BLUE}20" stroke="${BLUE}" stroke-width="1.3"/>`:''}<circle cy="-7" r="2.3" fill="${color}"/><path d="M0-3V5M-4 1L0-3 4 1M-3 10L0 5 3 10" stroke="${color}" stroke-width="1.7" stroke-linecap="round" fill="none"/><title>${esc(u.id)} · ${status}</title></g>`}
  const km=scale>50?1:2;svg+=`<path d="M23 165V169H${23+km*scale}V165" stroke="#8394AF" fill="none"/><text x="23" y="183" fill="#8394AF" font-size="9">${km} km</text></svg>`;
  this.$('map').innerHTML=svg;
  for(const node of this.$('map').querySelectorAll('[data-user]')){const select=()=>this.selectUser(node.dataset.user);node.onclick=select;node.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select()}}}
 }
 playback(){
  const button=this.$('play');if(!button)return;
  // Keep the pointer target intact between mousedown and mouseup during replay.
  if(this.playButtonNode!==button||this.renderedPlayState!==this.state.play){
   button.innerHTML=(this.state.play?'<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M8 5v14m8-14v14" fill="none" stroke="currentColor" stroke-width="3"/></svg>':icon('play'))+`<span>${this.state.play?'Pause':'Play'}</span>`;
   button.setAttribute('aria-label',this.state.play?'Pause enhancement':'Play enhancement');
   this.playButtonNode=button;this.renderedPlayState=this.state.play;
  }
  this.$('timeline').value=this.state.time;this.$('time').textContent=clock(this.state.time);
  const period=String(Math.floor(this.state.time/10800));if(this.$('period').value!==period)this.$('period').value=period;
 }
 pause(){this.state.play=false;cancelAnimationFrame(this.raf);this.raf=null;this.playback()}
 startAnimation(){
  if(this.raf)return;const tick=now=>{this.raf=null;if(!this.visible||!this.state.play||!this.sim)return;const dt=document.hidden?0:Math.max(0,Math.min(.25,(now-this.last)/1000));this.last=now;
   this.state.time=Math.min(this.sim.replayDuration,this.state.time+dt*this.state.speed);const frame=Math.floor(this.state.time/this.manifest.decision_step_s);
   if(frame!==this.frame){this.frame=frame;this.update()}else if(now-(this.lastDraw||0)>65){this.scene.animate({time_s:this.state.time});this.lastDraw=now;this.playback()}
   if(this.state.time>=this.sim.replayDuration)this.pause();else this.raf=requestAnimationFrame(tick);
  };this.last=performance.now();this.raf=requestAnimationFrame(tick);
 }
 fail(error,initial=false){this.onError(error);if(initial){this.scene?.dispose();this.scope?.dispose();this.host.innerHTML=`<div class="eh-loading" role="alert"><p>${esc(error.message||error)}</p><button class="eh-primary" data-eh="retry">Retry loading</button></div>`;this.$('retry').onclick=()=>this.init()}else{this.pause();this.loading=true;this.controlsDisabled(true);this.$('loading').hidden=false;this.$('loading').innerHTML=`<p>${esc(error.message||error)}</p><button data-eh="retry">Retry</button>`;this.$('retry').onclick=()=>this.loadWindow().catch(e=>this.fail(e))}}
 show(){this.visible=true;this.host.hidden=false;requestAnimationFrame(()=>this.resize())}
 hide(){this.visible=false;this.pause();this.host.hidden=true}
 resize(){this.scene?.resize();this.scope?.resize()}
 dispose(){this.sequence++;this.pause();this.scene?.dispose();this.scope?.dispose();this.host.replaceChildren()}
}
