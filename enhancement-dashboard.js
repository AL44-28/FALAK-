import {EnhancementLab} from './lab/workspace.js?v=one-second-1';
import {PhaseTwo} from './phase2/validation.js?v=inputs-1';
import {PhaseOne} from './phase1/view.js?v=orbit-count-2';
import {ecef} from './simulation.js?v=saudi-shell-2';
import {regionTrackingLink} from './pass-tracking.js?v=saudi-shell-2';
import {snrLabel} from './directional-radio.js?v=user-packets-1';
import {BeamReplay, loadServiceComparison, saudiClock} from './enhancement-replay.js?v=one-second-1';
import {packetWindowSeconds} from './packet-service.js?v=user-packets-1';
import {createScene} from './scene.js?v=globe-2';
import {createScope} from './scope.js';
import {saveText} from './probability-plots.js';
import {makeSceneSimulation} from './enhancement-model.js?v=compare-100m';

import {AMBER, GREEN, BLUE, RED} from './mission-palette.js';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number=(value,d=1)=>value!=null&&Number.isFinite(Number(value))?Number(value).toLocaleString('en',{maximumFractionDigits:d}):'—';
const clock=s=>[Math.floor(s/3600),Math.floor(s/60)%60,Math.floor(s)%60].map(v=>String(v).padStart(2,'0')).join(':');
const gapLabel=seconds=>seconds<60 ? seconds+' s' : Math.floor(seconds/60)+' min'+(seconds%60?' '+seconds%60+' s':'');
const mean=values=>values.length?values.reduce((a,b)=>a+b,0)/values.length:NaN;
const icon=name=>`<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const csv=rows=>{if(!rows.length)return '';const keys=[...new Set(rows.flatMap(row=>Object.keys(row)))],cell=v=>'"'+String(v??'').replaceAll('"','""')+'"';return [keys.map(cell).join(','),...rows.map(row=>keys.map(key=>cell(row[key])).join(','))].join('\n')+'\n'};

/** Separate geometric experiment. It never changes Mission Control. */
export class EnhancementDashboard{
 constructor(host,{duration,onError=()=>{}}={}){
  this.host=host;this.duration=duration;this.onError=onError;this.visible=false;this.sequence=0;this.selectBestOnNextUpdate=true;this.manualSatellite=false;
  this.state={day:1,region:'Madinah',user:null,sat:0,time:0,speed:100,play:false};
  this.host.classList.add('enhancement-page');this.last=performance.now();
 }
 $(name){return this.host.querySelector('[data-eh="'+name+'"]')}
 async init(){
  this.host.innerHTML='<div class="eh-loading" role="status"><span class="eh-loading-dot"></span>Loading Enhancement FALAK…</div>';
  try{
   [this.data,this.comparison]=await Promise.all([BeamReplay.load(),loadServiceComparison()]);
   this.manifest=this.data.manifest;
   if(this.comparison.design!==this.manifest.id||this.comparison.epoch!==this.manifest.epoch||this.comparison.duration_s!==this.duration)throw Error('Service comparison uses a different replay.');
   this.build();await this.loadWindow();
  }catch(error){this.dispose();throw error}
  return this;
 }
 build(){
  this.host.innerHTML=`
   <header class="mission-heading"><div><h1><span class="enhancement-star" aria-hidden="true">★</span> Enhancement FALAK<span class="heading-dot">.</span></h1>
     <dl class="fleet-totals" aria-label="Enhanced constellation"><div><dd>${this.manifest.satellites.length}</dd><dt>satellites</dt></div><div><dd>${this.manifest.beams_per_satellite}</dd><dt>beams / satellite</dt></div><div><dd>5</dd><dt>regions</dt></div><div><dd>100</dd><dt>users</dt></div></dl></div>
    <nav class="p1-tabs" aria-label="Enhancement views">
      <button data-eh="simulation-tab" aria-controls="eh-simulation" aria-pressed="true">Simulation</button>
      <button data-eh="phase-tab" aria-controls="eh-phase1" aria-pressed="false">Phase I · System Design</button>
      <button data-eh="validation-tab" aria-controls="eh-phase2" aria-pressed="false">Phase II · Validation</button>
      <button data-eh="lab-tab" aria-controls="eh-lab" aria-pressed="false">Python Lab</button>
    </nav>
   </header>
   <section id="eh-phase1" data-eh="phase-pane" class="p1-root" aria-label="Phase I · System Design" hidden></section>
   <section id="eh-phase2" data-eh="validation-pane" class="p1-root p2-root" aria-label="Phase II · Validation" hidden></section>
   <section id="eh-lab" data-eh="lab-pane" aria-label="Enhancement Python Lab" hidden></section>
   <div id="eh-simulation" data-eh="sim-pane">
   <div class="eh-filterbar" aria-label="Enhancement selection">
    <label>Region<select data-eh="region" aria-label="Enhancement region"></select></label>
   </div>
   <details class="eh-comparison" data-eh="comparison">
    <summary><span>100-minute comparison</span><small>Longest enhanced outage across all users <strong>${gapLabel(this.comparison.enhancement.longest_outage_s)}</strong> · target ≤ ${this.comparison.target_outage_s} s</small></summary>
    <div class="eh-comparison-body"><h2 data-eh="comparison-region"></h2>
     <div class="eh-comparison-pair">${['original','enhancement'].map((design,i)=>`
      <article><h3>${i?'Enhancement':'Original'}</h3><dl>
       <div><dt>Connected time · least-served user</dt><dd data-eh="${design}-connectivity"></dd></div>
       <div><dt>Longest outage · any user</dt><dd data-eh="${design}-outage"></dd></div></dl></article>`).join('')}</div>
     <p>${this.comparison.enhancement.users_passing} of ${this.comparison.users} enhanced users met both targets across the five cities · ≥ ${this.comparison.target_connectivity_pct}% connected time · ≤ ${this.comparison.target_outage_s} s per outage.</p>
    </div>
   </details>
   <div class="eh-workspace">
    <section class="eh-globe-card"><div class="eh-globe-top"><div><h2>Saudi orbital passes</h2><span class="orbit-facts-summary">2 orbits · ${this.manifest.satellites[0].inclination_deg}° inclination · ${number(this.data.radio.phy_rate_bps/1000)} kb/s</span></div><div class="globe-actions"><button data-eh="overflight" title="Jump to a direct Saudi overflight by the selected satellite">Show Saudi overflight</button><button data-eh="home" title="Saudi Arabia overview">${icon('globe')} Overview</button></div></div><div id="enhancementEarth" class="eh-earth" aria-label="Enhanced constellation from recorded trajectories"></div><div class="eh-scene-caption"><strong data-eh="overhead">—</strong><span data-eh="visible">—</span><small data-eh="tracking">—</small></div><div class="handover-status" aria-live="off"><span>Scheduled regional beam</span><strong data-eh="serving">—</strong><small data-eh="takeover"></small></div><section class="eh-service-counts" aria-labelledby="eh-service-title">
      <div class="eh-service-heading"><div><h3 id="eh-service-title">Users connected to <span data-eh="service-satellite"></span></h3>
       <small class="eh-service-window">Two-way packets · last ${packetWindowSeconds} s · Strong = ${packetWindowSeconds}/${packetWindowSeconds}</small></div>
       <div class="eh-ring-key"><span class="ring-strong">Strong</span><span class="ring-partial">Partial</span><span class="ring-beam">Beam only</span><span class="ring-other">Via other satellites</span><span>No other link</span></div></div>
      <div class="eh-city-gauges" data-eh="service-regions">${this.manifest.regions.map(({name})=>`
       <button type="button" class="eh-city-gauge" data-service-region="${esc(name)}" aria-pressed="false">
        <span class="eh-count-ring" aria-hidden="true"><span class="eh-ring-center"><b data-connected>0</b><small> / <span data-total>${this.data.groups.get(name).length}</span></small></span></span>
        <strong>${esc(name)}</strong><small><span data-assigned>0</span> on beam</small><small class="eh-via-others"><span data-others>0</span> via others</small>
       </button>`).join('')}</div>
     </section><div class="eh-visible-now"><span data-eh="visible-label">Visible now</span><div data-eh="candidates" aria-label="Satellites with beam access">${this.data.satellites.map(s=>`<button data-visible-satellite="${s.index}" aria-pressed="false" style="--eh-orbit:${s.orbit_color||s.color}" hidden><i></i><strong>${esc(s.name)}</strong><span></span></button>`).join('')}<small data-eh="no-candidate" hidden>No eligible satellite</small></div></div><div class="eh-satellites" data-eh="legend" aria-label="Enhanced satellites"></div><div class="eh-stage-loading" data-eh="loading" role="status">Loading recorded trajectories…</div></section>
    <aside class="eh-sidebar">
     <section class="eh-user-card"><div class="eh-card-heading"><h2>Users</h2><span data-eh="regional-count">—</span></div><div data-eh="map" class="eh-user-map" aria-label="Regional user connection status across all satellites"></div><div class="eh-map-key"><span><i style="background:${GREEN}"></i><b data-eh="connected-now">—</b> Strong</span><span><i style="background:${AMBER}"></i><b data-eh="covered-now">—</b> Partial</span><span><i style="background:${RED}"></i><b data-eh="uncovered-now">—</b> No two-way service</span></div><div class="eh-user-readout" data-eh="user-readout" hidden><strong data-eh="user-heading"></strong><div>Assigned beam · <span data-eh="user-beam"></span></div><div>Two-way exchanges · <span data-eh="user-exchanges"></span></div><div>Expected two-way success · <span data-eh="user-probability"></span></div><div>Uplink · <span data-eh="user-ul"></span></div><div>Downlink · <span data-eh="user-dl"></span></div><div data-eh="user-range"></div></div></section>
     <section class="eh-craft-card"><div class="eh-craft-access"><span data-eh="selected-status">—</span><button data-eh="best" title="Inspect the best eligible satellite for the current selection">Best eligible</button></div><div class="eh-craft-picker"><button data-eh="previous" aria-label="Previous enhanced satellite">‹</button><select data-eh="satellite" aria-label="Enhanced satellite"></select><button data-eh="next" aria-label="Next enhanced satellite">›</button></div><div id="enhancementScope" class="eh-craft-scope" aria-label="Selected enhanced satellite model"></div><div class="eh-facts"><div><span>Orbital speed</span><strong data-eh="velocity">—</strong></div><div><span>Inclination</span><strong data-eh="inclination">—</strong></div><div><span data-eh="elevation-label">Peak elevation</span><strong data-eh="elevation">—</strong></div></div><div class="eh-position" data-eh="position">—</div>
       <div class="eh-rf"><small data-eh="rf-reference"></small><div><span>Uplink <small data-eh="ul-freq"></small></span><strong data-eh="ul-snr">—</strong></div><div><span>Downlink <small data-eh="dl-freq"></small></span><strong data-eh="dl-snr">—</strong></div></div>
       <div class="eh-pass-controls"><span data-eh="pass-count"></span><button data-eh="entry">Show scheduled entry</button><button data-eh="gap">Show gap filled</button><small data-eh="event-clock"></small></div></section>
    </aside>
   </div>
   <div class="eh-playback" aria-label="Enhancement playback"><button data-eh="reset" title="Reset replay">${icon('reset')}</button><button data-eh="play" class="eh-play" aria-label="Play enhancement">${icon('play')}<span>Play</span></button><output data-eh="time">00:00:00</output><input data-eh="timeline" aria-label="Enhancement time" type="range" min="0" max="${this.duration}" step="1" value="0"><small data-eh="end">${clock(this.duration)}</small><select data-eh="speed" aria-label="Enhancement speed">${[1,5,10,25,50,100,200,400].map(v=>`<option value="${v}" ${v===100?'selected':''}>${v}×</option>`).join('')}</select></div>
   <footer class="eh-source"><span data-eh="source-day"></span><span>Playback time since mission start</span><button class="mission-action" data-eh="schedule-download">Download handover schedule</button></footer>
   </div>
`;
  const regions=this.regionNames();
  if(!regions.includes(this.state.region))this.state.region=regions[0];
  this.$('region').innerHTML=regions.map(name=>`<option>${esc(name)}</option>`).join('');this.$('region').value=this.state.region;
  this.renderComparison();
  const planes=[...new Set(this.data.satellites.map(s=>s.plane))];
  this.$('legend').innerHTML=planes.map(plane=>{
   const members=this.data.satellites.filter(s=>s.plane===plane);
   const buttons=members.map(s=>`<button type="button" data-satellite="${s.index}" aria-pressed="false">${esc(s.name)}</button>`).join('');
   return `<div class="orbit-members" style="--eh-orbit:${members[0].orbit_color}"><strong><i></i>Orbit ${plane+1} · ${members.length} satellites</strong><div>${buttons}</div></div>`;
  }).join('');
  this.$('satellite').innerHTML=this.manifest.satellites.map((s,i)=>`<option value="${i}">${esc(s.name)}</option>`).join('');
  this.candidateButtons=Array.from(this.$('candidates').querySelectorAll('[data-visible-satellite]'));
  this.regionGauges=Array.from(this.$('service-regions').querySelectorAll('[data-service-region]'),button=>({
   button,assigned:button.querySelector('[data-assigned]'),connected:button.querySelector('[data-connected]'),others:button.querySelector('[data-others]')
  }));
  this.bind();
 }
 renderComparison(){
  const region=this.state.region, record=this.comparison.regions[region];
  this.$('comparison-region').textContent=region+' · '+record.users+' users';
  for(const design of ['original','enhancement']){
   const metrics=record[design];
   this.$(design+'-connectivity').textContent=number(100*metrics.least_connected_s/this.comparison.duration_s,2)+'%';
   this.$(design+'-outage').textContent=gapLabel(metrics.longest_outage_s);
  }
 }
 regionNames(){return this.manifest.regions.map(r=>typeof r==='string'?r:r.name)}
 switchView(view,step,event){
  this.pause();
  for(const [name,pane] of [['simulation','sim'],['phase','phase'],['validation','validation'],['lab','lab']]){
   this.$(pane+'-pane').hidden=name!==view;
   this.$(name+'-tab').setAttribute('aria-pressed',String(name===view));
  }
  window.scrollTo({top:0,behavior:'instant'});
  if(view!=='phase')this.phaseOne?.stop();
  if(view!=='lab')this.lab?.leave();
  if(view==='lab'){
   history.replaceState(null,'','#enhancement-python');
   this.lab??=new EnhancementLab(this.$('lab-pane'),this.data,this.duration,()=>this.state);
   return;
  }
  if(view==='validation'){
   this.phaseTwo??=new PhaseTwo(this.$('validation-pane'),this.comparison);
   return this.phaseTwo.open(step);
  }
  if(view==='phase'){
   this.phaseOne??=new PhaseOne(this.$('phase-pane'),evt=>this.switchView('simulation',null,evt),
     ()=>this.switchView('validation','comparison'));
   return this.phaseOne.open(step||this.phaseOne.step?.id);
  }
  history.replaceState(null,'','#enhancement');
  if(event){
   this.state.time=Number(event.takeover_s);
   this.state.region=event.city;this.$('region').value=event.city;this.state.user=null;
   this.renderComparison();
   this.selectSatellite(this.manifest.satellites.findIndex(s=>s.name===event.incoming));
  }
  requestAnimationFrame(()=>{
   if(!this.visible||this.$('sim-pane').hidden)return;
   this.resize();
   if(event)this.$('serving').scrollIntoView({block:'center'});
  });
 }
 bind(){
  for(const name of ['simulation','phase','validation','lab'])this.$(name+'-tab').onclick=()=>this.switchView(name);
  for(const kind of ['overflight','entry','gap'])this.$(kind).onclick=()=>this.jumpEvent(kind);
  this.$('legend').onclick=e=>{const button=e.target.closest('button[data-satellite]');if(button)this.selectSatellite(+button.dataset.satellite)};
  this.$('region').onchange=e=>this.selectRegion(e.target.value);
  this.$('service-regions').onclick=e=>{
   const city=e.target.closest('[data-service-region]');if(!city)return;
   this.manualSatellite=true;this.selectRegion(city.dataset.serviceRegion);
  };
  this.$('candidates').onclick=e=>{const button=e.target.closest('[data-visible-satellite]');if(button)this.selectSatellite(+button.dataset.visibleSatellite)};
  const selectMapUser=e=>{const node=e.target.closest('[data-user]');if(node)this.selectUser(node.dataset.user)};
  this.$('map').onclick=selectMapUser;
  this.$('map').onkeydown=e=>{if((e.key==='Enter'||e.key===' ')&&e.target.closest('[data-user]')){e.preventDefault();selectMapUser(e)}};
  this.$('satellite').onchange=e=>this.selectSatellite(+e.target.value);
  this.$('previous').onclick=()=>this.selectSatellite(this.state.sat-1);this.$('next').onclick=()=>this.selectSatellite(this.state.sat+1);
  this.$('best').onclick=()=>{this.pause();this.manualSatellite=false;this.selectBestOnNextUpdate=true;this.update()};
  this.$('home').onclick=()=>this.scene?.home();this.$('reset').onclick=()=>{this.pause();this.state.time=0;this.update()};
  this.$('play').onclick=()=>{if(!this.sim)return;if(this.state.time>=this.sim.replayDuration)this.state.time=0;this.frame=null;this.state.play=!this.state.play;this.last=performance.now();this.playback();if(this.state.play)this.startAnimation()};
  this.$('timeline').oninput=e=>{const time=+e.target.value;this.pause();this.state.time=time;this.update()};this.$('speed').onchange=e=>{this.state.speed=+e.target.value;this.last=performance.now()};
  this.$('schedule-download').onclick=()=>{
   const rows=Object.entries(this.manifest.service).flatMap(([region,entries])=>entries.filter(e=>e.end>0&&e.start<this.duration).map(e=>({
    region,pass_basis:e.basis,satellite:this.manifest.satellites[e.satellite]?.name??'Gap',added:this.manifest.satellites[e.satellite]?.added??false,
    rise_ksa:saudiClock(this.manifest,e.rise),entry_ksa:saudiClock(this.manifest,e.start),window_start_ksa:saudiClock(this.manifest,Math.max(0,e.start)),end_ksa:saudiClock(this.manifest,Math.min(this.duration,e.end)),
    start_s:Math.max(0,e.start),end_s:Math.min(this.duration,e.end),previous_mu_plus_sigma_ksa:saudiClock(this.manifest,e.previous_trigger)
   })));
   saveText('FALAK_regional_handovers.csv',csv(rows),'text/csv;charset=utf-8');
  };
 }
 async loadWindow(){
  this.pause();const sequence=++this.sequence;this.loading=true;this.$('loading').hidden=false;this.$('loading').textContent='Loading recorded trajectories…';this.controlsDisabled(true);
  try{
   const data=await this.data.loadTrajectory(this.duration);if(sequence!==this.sequence)return;
   this.dayData=data;this.sim=makeSceneSimulation(this.manifest,data,null);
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
 selectSatellite(index){if(!this.sim)return;this.pause();this.manualSatellite=true;this.selectBestOnNextUpdate=false;this.state.sat=(index+this.manifest.satellites.length)%this.manifest.satellites.length;this.$('satellite').value=this.state.sat;this.update()}
 selectRegion(name){this.pause();this.state.region=name;this.$('region').value=name;this.renderComparison();this.state.user=null;this.selectBestOnNextUpdate=!this.manualSatellite;this.update()}
 selectUser(id){this.pause();this.state.user=id;this.selectBestOnNextUpdate=!this.manualSatellite;this.update()}
 eventTimes(kind,satellite=this.state.sat,region=this.state.region){
  const end=this.sim.replayDuration,step=this.manifest.decision_step_s;
  if(kind==='entry')return this.manifest.service[region]
   .filter(e=>e.satellite===satellite&&e.end>0&&e.start<=end)
   .map(e=>Math.max(0,e.start));
  const audit=this.data.audit?.satellites[satellite];
  const windows=kind==='overflight'?audit?.overflights:audit?.region_gaps[region]?.windows;
  return (windows??[]).filter(([a,b])=>a<=end&&b>0).map(([a,b])=>{
   const first=Math.max(0,a),last=Math.min(end,b-step);
   return first+step*Math.floor((last-first)/(2*step));
  });
 }
 jumpEvent(kind){
  const s=this.state.sat,region=this.state.region,choices=this.eventTimes(kind);
  const time=choices.find(t=>t>this.state.time)??choices[0];
  let selected=null;
  if(kind==='gap'&&time!=null){
   const sample=this.data.snapshot(time,region,s);
   selected=sample.users.find(u=>u.assigned===s&&(s<this.manifest.original_count?u.visible_satellites.length===1:u.visible_satellites.every(i=>i>=this.manifest.original_count)))?.id;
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
  snapshot.ground_tracks=this.data.groundTrails(snapshot,overhead,this.dayData);
  snapshot.geometric_links=u?this.data.links(snapshot,u):regionTrackingLink(snapshot,region,this.data.centers.get(region.name),
   {minElevation:this.manifest.elevation_threshold_deg,beamwidth:this.manifest.beamwidth_deg},[this.state.sat,snapshot.serving]);
  const sweeps=(this.manifest.national_sweeps??[]).filter(s=>s.start<=snapshot.time_s&&snapshot.time_s<s.end);
  snapshot.national_links=sweeps.map(s=>({satellite_index:s.satellite,target_xyz_km:ecef(s.lat,s.lon),color:'#FFCE72'}));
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
  this.$('position').textContent=`${number(Math.abs(s.lat),2)}° ${s.lat>=0?'N':'S'} / ${number(Math.abs(s.lon),2)}° ${s.lon>=0?'E':'W'}`;
  this.$('satellite').value=String(this.state.sat);
  this.$('overhead').textContent='Over Saudi Arabia · '+(overhead.map(pass=>snapshot.satellites[pass.index].name).join(', ')||'None');
  const track=snapshot.geometric_links[0];
  this.$('tracking').textContent=track?`Dashed tracking line · ${snapshot.satellites[track.satellite_index].name} → ${u?.id??region.name}`:'No tracking line in view';
  this.$('visible').textContent=`${this.state.region} · ${snapshot.satellites.filter(v=>v.access_users>0).length} satellites with beam access`;
  this.$('regional-count').textContent=`${snapshot.users.length} · all satellites`;
  this.$('connected-now').textContent=snapshot.counts.strong;this.$('covered-now').textContent=snapshot.counts.partial;this.$('uncovered-now').textContent=snapshot.counts.total-snapshot.counts.connected;
  this.$('user-readout').hidden=!u;
  if(u){
   const link=u.assignedRadio,assigned=snapshot.satellites[u.assigned];
   const reason=!assigned?'No eligible beam':!link?.connected?'Below the two-way SNR threshold':u.packets.strong?'Strong packet delivery':u.packets.connected?'Partial packet delivery':'No two-way packets delivered';
   const metric=(direction,delivered)=>direction?`${delivered}/${u.packets.samples} delivered · ${snrLabel(direction)} · BER ${direction.ber.toExponential(2)} · expected ${direction.goodput.toFixed(1)} bit/s`:'—';
   this.$('user-heading').textContent=u.id+' · '+reason;
   this.$('user-beam').textContent=assigned?.name??'None';
   this.$('user-exchanges').textContent=u.packets.samples?`${u.packets.exchanges} / ${u.packets.samples} on this beam`:'—';
   this.$('user-probability').textContent=link?number(100*link.exchangeProbability,2)+'%':'—';
   this.$('user-ul').textContent=metric(link?.ul,u.packets.uplink);this.$('user-dl').textContent=metric(link?.dl,u.packets.downlink);
   this.$('user-range').textContent=link?number(link.range,1)+' km slant range · '+number(link.elevation,1)+'° elevation':'';
  }
  const reference=u??snapshot.users.reduce((best,v)=>v.inspectedRadio&&(!best||v.inspectedRadio.elevation>best.inspectedRadio.elevation)?v:best,null);
  const radio=this.data.radio,link=reference?.inspectedRadio;
  this.$('rf-reference').textContent=reference?`Modelled SNR · ${reference.id}${u?'':' · highest eligible elevation'}`:'Modelled SNR · no eligible user';
  this.$('ul-freq').textContent=radio?(radio.ul_hz/1e9).toFixed(3)+' GHz':'';
  this.$('dl-freq').textContent=radio?(radio.dl_hz/1e9).toFixed(3)+' GHz':'';
  this.$('ul-snr').textContent=snrLabel(link?.ul);this.$('dl-snr').textContent=snrLabel(link?.dl);
  const audit=this.data.audit?.satellites[this.state.sat];
  if(audit){
   const visits=this.eventTimes('overflight');
   const over=overhead.some(pass=>pass.index===s.index);
   this.$('pass-count').textContent=`${over?'Over Saudi Arabia now · ':''}${visits.length} Saudi overflights in this replay`;
   this.$('overflight').disabled=!visits.length;
   this.$('entry').disabled=!this.eventTimes('entry').length;
   this.$('gap').disabled=!this.eventTimes('gap').length;
   this.$('event-clock').textContent=saudiClock(this.manifest,snapshot.packet_time_s)+' KSA · '+this.state.region;
  }
  const serving=snapshot.satellites[snapshot.serving];
  this.$('serving').textContent=serving?serving.name+(serving.added?' · added':''):'No regional beam';
  this.$('takeover').textContent=serving?(snapshot.entry.basis==='two_way'?'RF window opens ':'Beam visible ')+saudiClock(this.manifest,snapshot.entry.rise)+' · Took over '+saudiClock(this.manifest,snapshot.entry.start)+' KSA':'';
  this.renderServiceCounts(snapshot.packet_time_s,s);
  this.renderCandidates(u,snapshot);
  this.$('satellite').style.color=s.orbit_color||s.color||BLUE;
  for(const button of this.$('legend').querySelectorAll('button'))button.setAttribute('aria-pressed',String(+button.dataset.satellite===this.state.sat));
  this.drawUsers(snapshot.users);this.playback();
 }
 renderServiceCounts(time,satellite){
  const name=this.$('service-satellite');if(name.textContent!==satellite.name)name.textContent=satellite.name;
  const regions=this.data.satelliteUsersByRegion(time,satellite.index);
  regions.forEach(({region,total,assigned,connected,strong,otherConnected},i)=>{
   const gauge=this.regionGauges[i],button=gauge.button;
   const label=`View ${region} users. ${connected} of ${total} on ${satellite.name} delivered two-way packets in the last ${packetWindowSeconds} seconds. ${strong} strong, ${connected-strong} partial. ${assigned} assigned to this satellite. ${otherConnected} connected via other satellites.`;
   if(button.title!==label){
    if(gauge.assigned.textContent!==String(assigned))gauge.assigned.textContent=assigned;
    if(gauge.connected.textContent!==String(connected))gauge.connected.textContent=connected;
    if(gauge.others.textContent!==String(otherConnected))gauge.others.textContent=otherConnected;
    for(const [key,value] of Object.entries({strong,connected,assigned,accounted:assigned+otherConnected})){
     button.style.setProperty('--'+key,`${total?100*value/total:0}%`);
    }
    button.title=label;button.setAttribute('aria-label',label);
   }
   button.setAttribute('aria-pressed',String(region===this.state.region));
  });
 }
 renderCandidates(user,snapshot){
  this.$('visible-label').textContent=`Beam eligible · ${user?user.id:this.state.region}`;
  let any=false;
  for(const button of this.candidateButtons){
   const index=+button.dataset.visibleSatellite,sat=snapshot.satellites[index];
   const eligible=user?user.visible_satellites.includes(index):sat.access_users>0;
   button.hidden=!eligible;
   if(!eligible)continue;
   any=true;
   const value=user?number(user.elevations_deg[index],1)+'°':sat.access_users+(sat.access_users===1?' user':' users');
   if(button.lastElementChild.textContent!==value)button.lastElementChild.textContent=value;
   button.setAttribute('aria-pressed',String(index===this.state.sat));
   button.title='Inspect '+sat.name+' · '+value;
  }
  this.$('no-candidate').hidden=any;
 }
 drawUsers(users){
  if(this.mapRegion!==this.state.region){
   const lat=mean(users.map(u=>u.lat)),lon=mean(users.map(u=>u.lon));
   const points=users.map(u=>({id:u.id,x:(u.lon-lon)*111.195*Math.cos(lat*Math.PI/180),y:(u.lat-lat)*111.195}));
   const maxX=Math.max(.1,...points.map(p=>Math.abs(p.x))),maxY=Math.max(.1,...points.map(p=>Math.abs(p.y)));
   const scale=Math.min(134/maxX,57/maxY),km=scale>50?1:2;
   const grid=Array.from({length:5},(_,i)=>`<path d="M${44+i*68} 28V159 M44 ${28+i*32.75}H316" stroke="#8298aa15" fill="none"/>`).join('');
   const people=points.map(p=>`<g data-user="${esc(p.id)}" role="button" tabindex="0" transform="translate(${180+p.x*scale},${95-p.y*scale})" class="eh-person"><circle class="eh-selection" r="13" fill="${BLUE}20" stroke="${BLUE}" stroke-width="1.3"/><circle cy="-7" r="2.3" fill="currentColor"/><path d="M0-3V5M-4 1L0-3 4 1M-3 10L0 5 3 10" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" fill="none"/><title></title></g>`).join('');
   const map=this.$('map');
   map.innerHTML=`<svg viewBox="0 0 360 190" role="group" aria-label="${esc(this.state.region)} users">${grid}<text x="330" y="25" fill="#8394AF" font-size="10">N ↑</text>${people}<path d="M23 165V169H${23+km*scale}V165" stroke="#8394AF" fill="none"/><text x="23" y="183" fill="#8394AF" font-size="9">${km} km</text></svg>`;
   this.userMarkers=new Map(Array.from(map.querySelectorAll('[data-user]'),node=>[node.dataset.user,node]));
   this.mapRegion=this.state.region;
  }
  for(const user of users){
   const node=this.userMarkers.get(user.id),selected=String(user.id===this.state.user);
   if(node.getAttribute('aria-pressed')!==selected)node.setAttribute('aria-pressed',selected);
   const status=user.status==='Good'?'strong packet delivery':user.status==='Weak'?'partial packet delivery':user.visible?'beam assigned, no two-way service':'no beam';
   const label=user.id+' · '+status+(user.visible?' · '+this.manifest.satellites[user.assigned].name:'');
   if(node.getAttribute('aria-label')===label)continue;
   node.dataset.status=user.status;node.style.color=user.status==='Good'?GREEN:user.status==='Weak'?AMBER:RED;
   node.setAttribute('aria-label',label);node.lastElementChild.textContent=label;
  }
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
 }
 pause(){this.state.play=false;cancelAnimationFrame(this.raf);this.raf=null;this.playback()}
 startAnimation(){
  if(this.raf)return;const tick=now=>{this.raf=null;if(!this.visible||!this.state.play||!this.sim)return;const dt=document.hidden?0:Math.max(0,Math.min(.25,(now-this.last)/1000));this.last=now;
   this.state.time=Math.min(this.sim.replayDuration,this.state.time+dt*this.state.speed);const frame=Math.floor(this.state.time);
   if(frame!==this.frame){this.frame=frame;this.update()}else if(now-(this.lastDraw||0)>65){this.scene.animate({time_s:this.state.time});this.lastDraw=now;this.playback()}
   if(this.state.time>=this.sim.replayDuration)this.pause();else this.raf=requestAnimationFrame(tick);
  };this.last=performance.now();this.raf=requestAnimationFrame(tick);
 }
 fail(error,initial=false){this.onError(error);if(initial){this.scene?.dispose();this.scope?.dispose();this.host.innerHTML=`<div class="eh-loading" role="alert"><p>${esc(error.message||error)}</p><button class="eh-primary" data-eh="retry">Retry loading</button></div>`;this.$('retry').onclick=()=>this.init()}else{this.pause();this.loading=true;this.controlsDisabled(true);this.$('loading').hidden=false;this.$('loading').innerHTML=`<p>${esc(error.message||error)}</p><button data-eh="retry">Retry</button>`;this.$('retry').onclick=()=>this.loadWindow().catch(e=>this.fail(e))}}
 show(){this.visible=true;this.host.hidden=false;requestAnimationFrame(()=>this.resize())}
 hide(){this.visible=false;this.lab?.leave();this.phaseOne?.stop();this.pause();this.host.hidden=true}
 resize(){if(this.$('sim-pane')?.hidden)return;this.scene?.resize();this.scope?.resize()}
 dispose(){this.sequence++;this.lab?.dispose();this.phaseOne?.dispose();this.pause();this.scene?.dispose();this.scope?.dispose();this.host.replaceChildren()}
}
